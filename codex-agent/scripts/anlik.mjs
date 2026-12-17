#!/usr/bin/env node
// codex-agent · scripts/anlik.mjs
//
// Codex bir klasöre yazmadan önce durumun kaydını ya da listesini alır, iş bitince Codex'in değişikliklerini
// çıkarır ve kullanıcı onaylarsa geri alır.
//
// Kullanım:
//   node anlik.mjs kaydet  --is <id>
//   node anlik.mjs fark    --is <id> [--izinli <desen>]...
//   node anlik.mjs geri-al --is <id> [--yol <yol>]... [--onay]
//                                  --onay olmadan yalnızca planı gösterir; --yol yalnızca verilen dosya ya da
//                                  klasörleri geri alır (ör. kapsam dışı değişiklikler)
//
// Geri alma kaydı yalnızca istenirse alınır (relay hazirla --kayit). Kayıt istenmezse dosya kopyalanmaz ve
// .git'e bir şey yazılmaz; yalnızca dosya listesi (yol, boyut, zaman) tutulur. Denetim değişen dosyaları yine
// görür, geri alma kısmi olur.
//
// Modlar:
//   git    Proje commit'i olan bir git deposuysa. Kayıtla: `git stash create` kaydı alır (hiçbir dosya ve
//          staged alanı değişmez) ve git'in izlemediği (ignore edilmemiş) dosyaları yedekler. Kayıtsız: HEAD
//          ile kaydedilmemiş ve izlenmeyen dosyaların listesi tutulur. Fark, kayda ya da HEAD'e göre `git diff`
//          ve listelerin karşılaştırmasıyla çıkar.
//   kopya  Git deposu olmayan klasörde kayıt istenirse çalışma klasörünün kopyası iş klasörüne alınır.
//   liste  Git deposu olmayan klasörde kayıt istenmezse yalnızca dosya listesi tutulur.
//   cikti  Çıktı klasörü boş başlar; fark klasördeki dosyalardır, geri alma onları siler.
//
// Kayıtsız geri alma: Codex'in yeni oluşturduğu dosyalar silinir; git deposunda iş öncesinde temiz olan
// izlenen dosyalar HEAD'deki hâline döner. Önceden değişmiş ya da izlenmeyen dosyalardaki ve git dışındaki
// değişiklikler geri alınamaz; plan bunları ayrıca listeler.
//
// Sınırlar: git'in yok saydığı dosyalar ve boş klasörler izlenmez. Geri alma, iş sırasında aynı klasörde
// kullanıcının yaptığı değişiklikleri de geri alır. Gizli dosyalar (.env* vb.) okunmaz ve yedeklenmez;
// değişirlerse yalnızca bildirilir. HEAD ve staged alanı değişirse bildirilir, dokunulmaz.

import {
  chmodSync, copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync,
  realpathSync, rmSync, rmdirSync, symlinkSync, unlinkSync, writeFileSync,
} from "node:fs";
import { dirname, join, posix as yolPosix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  KullanimHatasi, argumanlar, atomikYaz, ayarlariOku, calistirAna, desenEslesir, dosyaOzeti,
  dosyalariGez, git, gizliDosyaMi, isCalisiyorMu, isKaydiOku, jsonOku, metinOzeti, yazdir,
} from "./ortak.mjs";

const DOSYA_SINIRI = 5 * 1024 * 1024;
const TOPLAM_SINIR = 200 * 1024 * 1024;
const KOPYA_DOSYA_SINIRI = 5000;
const LISTE_DOSYA_SINIRI = 50_000;
const YEDEK_DOSYA_SINIRI = 2000;
const LISTE_SINIRI = 200;
const YAMA_DOSYA_SINIRI = 500;
const DIFF = ["--no-color", "--no-ext-diff", "--no-textconv", "--no-renames"];
const LITERAL = { GIT_LITERAL_PATHSPECS: "1" };

const posix = (yol) => yol.split(sep).join("/");
const goreli = (kok, yol) => posix(relative(kok, yol));
const icinde = (onEk, yol) => onEk === "" || yol === onEk || yol.startsWith(`${onEk}/`);
const kisalt = (onEk, yol) => (onEk === "" ? yol : yol.slice(onEk.length + 1));

// ---------------------------------------------------------------- yardımcılar

function izlenmeyenleriListele(kok) {
  return git(kok, ["ls-files", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
}

function gitHead(kok) {
  return git(kok, ["rev-parse", "--verify", "-q", "HEAD"], { kabul: [0, 1] }).trim() || null;
}

/** İzlenen ama HEAD'den farklı olan (kaydedilmemiş, staged ya da silinmiş) dosyalar. Index'e yazmaz. */
function kaydedilmemisleriListele(kok, head) {
  return git(kok, ["diff", "--name-only", "-z", "--no-renames", head]).split("\0").filter(Boolean);
}

/** Kayıtsız modda bir dosyanın listesi: içerik kopyalanmaz. Yoksa "yok" olarak tutulur, klasörse atlanır. */
function listeKaydi(kok, yol) {
  const mutlak = join(kok, yol);
  let st;
  try {
    st = lstatSync(mutlak);
  } catch {
    return { yol, tur: "yok" };
  }
  if (st.isSymbolicLink()) return { yol, tur: "bag", hedef: readlinkSync(mutlak) };
  if (!st.isFile()) return null;
  return { yol, tur: "dosya", boyut: st.size, mtime: st.mtimeMs, mod: st.mode & 0o777, yedek: false, neden: "kayit_yok" };
}

function numstatOku(cikti) {
  const harita = new Map();
  for (const parca of cikti.split("\0")) {
    if (!parca) continue;
    const [eklenen, silinen, ...yol] = parca.split("\t");
    harita.set(yol.join("\t"), {
      eklenen: eklenen === "-" ? null : Number(eklenen),
      silinen: silinen === "-" ? null : Number(silinen),
    });
  }
  return harita;
}

function satirSay(mutlak) {
  try {
    const st = lstatSync(mutlak);
    if (!st.isFile() || st.size > DOSYA_SINIRI) return null;
    const icerik = readFileSync(mutlak);
    if (icerik.subarray(0, 8000).includes(0)) return null;
    if (!icerik.length) return 0;
    let sayi = 0;
    for (const bayt of icerik) if (bayt === 10) sayi += 1;
    return icerik[icerik.length - 1] === 10 ? sayi : sayi + 1;
  } catch {
    return null;
  }
}

function noIndexSayim(kok, once, simdi) {
  const cikti = git(kok, ["diff", ...DIFF, "--no-index", "--numstat", "--", once, simdi], { kabul: [0, 1] });
  const satir = cikti.split("\n").find(Boolean);
  if (!satir) return { eklenen: 0, silinen: 0 };
  const [eklenen, silinen] = satir.split("\t");
  return { eklenen: eklenen === "-" ? null : Number(eklenen), silinen: silinen === "-" ? null : Number(silinen) };
}

/** Bir dosyanın kaydı. Gizli, çok büyük ya da bütçeyi aşan dosyalar yedeklenmez, yalnızca boyut ve zamanı tutulur. */
function dosyaKaydi(kok, yol, yedekKok, butce, { yedekle = true, kati = false } = {}) {
  const mutlak = join(kok, yol);
  let st;
  try {
    st = lstatSync(mutlak);
  } catch {
    return null;
  }
  if (st.isSymbolicLink()) return { yol, tur: "bag", hedef: readlinkSync(mutlak) };
  if (!st.isFile()) return null;
  const kayit = { yol, tur: "dosya", boyut: st.size, mtime: st.mtimeMs, mod: st.mode & 0o777 };
  if (!yedekle) return { ...kayit, yedek: false, neden: "calisma_klasoru_disi" };
  if (gizliDosyaMi(yol)) return { ...kayit, yedek: false, neden: "gizli_dosya" };
  if (st.size > DOSYA_SINIRI) return { ...kayit, yedek: false, neden: "buyuk_dosya" };
  if (butce.bayt < st.size || butce.sayi <= 0) {
    if (kati) {
      throw new KullanimHatasi("çalışma klasörü geri alma kaydı için çok büyük; daha dar bir klasör seçin, kayıt almadan gönderin ya da çıktı klasörü kullanın");
    }
    return { ...kayit, yedek: false, neden: "toplam_sinir" };
  }
  const hedef = join(yedekKok, yol);
  mkdirSync(dirname(hedef), { recursive: true });
  copyFileSync(mutlak, hedef);
  butce.bayt -= st.size;
  butce.sayi -= 1;
  return { ...kayit, yedek: true, ozet: dosyaOzeti(hedef) };
}

function degisimDurumu(kok, kayit) {
  const mutlak = join(kok, kayit.yol);
  let st;
  try {
    st = lstatSync(mutlak);
  } catch {
    return kayit.tur === "yok" ? null : "silindi";
  }
  if (kayit.tur === "yok") return "eklendi";
  if (kayit.tur === "bag") {
    if (!st.isSymbolicLink()) return "degisti";
    return readlinkSync(mutlak) === kayit.hedef ? null : "degisti";
  }
  if (!st.isFile() || st.size !== kayit.boyut) return "degisti";
  if (kayit.ozet) return dosyaOzeti(mutlak) === kayit.ozet ? null : "degisti";
  return st.mtimeMs === kayit.mtime ? null : "degisti";
}

function ustKlasorler(yol) {
  const klasorler = [];
  let d = yolPosix.dirname(yol);
  while (d && d !== ".") {
    klasorler.push(d);
    d = yolPosix.dirname(d);
  }
  return klasorler;
}

function anlikOku(isKlasor) {
  const klasor = join(isKlasor, "anlik");
  const anlik = jsonOku(join(klasor, "anlik.json"));
  if (!anlik) throw new KullanimHatasi("bu iş için dosya listesi ya da kayıt yok (yazma yok modundaki işlerde tutulmaz)");
  return { ...anlik, klasor };
}

// ---------------------------------------------------------------- kaydet

function gitKaydet(meta, anlikKlasoru) {
  const kok = meta.proje_koku;
  const head = gitHead(kok);
  if (!head) return null;
  const stash = git(kok, [
    "-c", "user.name=codex-agent", "-c", "user.email=codex-agent@localhost", "stash", "create", `codex-agent ${meta.is}`,
  ]).trim();
  const kayit = stash || head;
  const indexAgaci = git(kok, ["rev-parse", stash ? `${stash}^2^{tree}` : "HEAD^{tree}"]).trim();
  const onEk = goreli(kok, meta.cd);
  const butce = { bayt: TOPLAM_SINIR, sayi: YEDEK_DOSYA_SINIRI };
  const yedekKok = join(anlikKlasoru, "yedek");
  const izlenmeyenler = izlenmeyenleriListele(kok)
    .map((yol) => dosyaKaydi(kok, yol, yedekKok, butce, { yedekle: icinde(onEk, yol) }))
    .filter(Boolean);
  return { mod: "git", geri_alma_kaydi: true, kok, cd: meta.cd, head, kayit, kirli: Boolean(stash), index_agaci: indexAgaci, izlenmeyenler };
}

/** Kayıtsız git modu: yalnızca HEAD ve listeler; .git'e yazmaz, dosya kopyalamaz. */
function gitListele(meta) {
  const kok = meta.proje_koku;
  const head = gitHead(kok);
  if (!head) return null;
  const kirliYollar = kaydedilmemisleriListele(kok, head);
  const kirliIzlenenler = kirliYollar.map((yol) => listeKaydi(kok, yol)).filter(Boolean);
  const izlenmeyenler = izlenmeyenleriListele(kok).map((yol) => listeKaydi(kok, yol)).filter((k) => k && k.tur !== "yok");
  return {
    mod: "git",
    geri_alma_kaydi: false,
    kok,
    cd: meta.cd,
    head,
    kayit: head,
    kirli: kirliYollar.length > 0,
    kirli_yollar: kirliYollar,
    kirli_izlenenler: kirliIzlenenler,
    index_ozeti: metinOzeti(git(kok, ["ls-files", "--stage", "-z"])),
    izlenmeyenler,
  };
}

/** Kayıtsız, git dışı mod: çalışma klasörünün dosya listesi. */
function dosyaListele(meta, not = null) {
  const kok = meta.cd;
  const dosyalar = [];
  const atlananKlasorler = [];
  for (const g of dosyalariGez(kok, { enFazla: LISTE_DOSYA_SINIRI })) {
    if (g.tur === "sinir") {
      throw new KullanimHatasi(`çalışma klasöründe ${LISTE_DOSYA_SINIRI}'den fazla dosya var; daha dar bir klasör seçin`);
    }
    if (g.tur === "atlanan_klasor") {
      atlananKlasorler.push(g.yol);
      continue;
    }
    const k = listeKaydi(kok, g.yol);
    if (k && k.tur !== "yok") dosyalar.push(k);
  }
  return { mod: "liste", geri_alma_kaydi: false, kok, cd: meta.cd, dosyalar, atlanan_klasorler: atlananKlasorler, not };
}

function kopyaKaydet(meta, anlikKlasoru, not = null) {
  const kok = meta.cd;
  const kopyaKok = join(anlikKlasoru, "kopya");
  const butce = { bayt: TOPLAM_SINIR, sayi: KOPYA_DOSYA_SINIRI };
  const dosyalar = [];
  const atlananKlasorler = [];
  for (const g of dosyalariGez(kok, { enFazla: KOPYA_DOSYA_SINIRI })) {
    if (g.tur === "sinir") {
      throw new KullanimHatasi(`çalışma klasöründe ${KOPYA_DOSYA_SINIRI}'den fazla dosya var; daha dar bir klasör seçin ya da çıktı klasörü kullanın`);
    }
    if (g.tur === "atlanan_klasor") {
      atlananKlasorler.push(g.yol);
      continue;
    }
    const k = dosyaKaydi(kok, g.yol, kopyaKok, butce, { kati: true });
    if (k) dosyalar.push(k);
  }
  return { mod: "kopya", geri_alma_kaydi: true, kok, cd: meta.cd, dosyalar, atlanan_klasorler: atlananKlasorler, not };
}

function ciktiKaydet(meta) {
  mkdirSync(meta.cikti, { recursive: true });
  const onceki = [...dosyalariGez(meta.cikti)].filter((g) => g.tur !== "atlanan_klasor").map((g) => g.yol);
  return { mod: "cikti", kok: meta.cikti, cd: meta.cikti, olusturuldu: Boolean(meta.cikti_olusturuldu), onceki };
}

function kayitOzeti(anlik) {
  const ozet = { mod: anlik.mod, zaman: anlik.zaman };
  if (anlik.mod !== "cikti") ozet.geri_alma_kaydi = anlik.geri_alma_kaydi !== false;
  if (anlik.mod === "git" && anlik.geri_alma_kaydi === false) {
    Object.assign(ozet, {
      head: anlik.head.slice(0, 12),
      kaydedilmemis_degisiklik_vardi: anlik.kirli,
      kaydedilmemis_dosya: anlik.kirli_yollar.length,
      izlenmeyen_dosya: anlik.izlenmeyenler.length,
    });
  } else if (anlik.mod === "liste") {
    Object.assign(ozet, {
      dosya: anlik.dosyalar.length,
      atlanan_klasorler: anlik.atlanan_klasorler,
      ...(anlik.not ? { not: anlik.not } : {}),
    });
  } else if (anlik.mod === "git") {
    const yedeklenmeyen = anlik.izlenmeyenler.filter((k) => k.yedek === false && k.neden !== "calisma_klasoru_disi");
    Object.assign(ozet, {
      kayit: anlik.kayit.slice(0, 12),
      kaydedilmemis_degisiklik_vardi: anlik.kirli,
      izlenmeyen_dosya: anlik.izlenmeyenler.length,
      yedeklenmeyen: yedeklenmeyen.map((k) => ({ yol: k.yol, neden: k.neden })).slice(0, 50),
    });
  } else if (anlik.mod === "kopya") {
    const yedeklenmeyen = anlik.dosyalar.filter((k) => k.yedek === false);
    Object.assign(ozet, {
      dosya: anlik.dosyalar.length,
      yedeklenmeyen: yedeklenmeyen.map((k) => ({ yol: k.yol, neden: k.neden })).slice(0, 50),
      atlanan_klasorler: anlik.atlanan_klasorler,
      ...(anlik.not ? { not: anlik.not } : {}),
    });
  } else {
    Object.assign(ozet, { cikti_klasoru: anlik.kok });
  }
  return ozet;
}

export function kaydet(isId) {
  const { klasor, meta } = isKaydiOku(isId);
  if (meta.yer === "yazma_yok") throw new KullanimHatasi("yazma yok modundaki işlerde dosya listesi ve kayıt gerekmez");
  const anlikKlasoru = join(klasor, "anlik");
  const kayitYolu = join(anlikKlasoru, "anlik.json");
  const mevcut = jsonOku(kayitYolu);
  if (mevcut) return { ...kayitOzeti(mevcut), zaten_vardi: true };
  rmSync(anlikKlasoru, { recursive: true, force: true });
  mkdirSync(anlikKlasoru, { recursive: true });
  let anlik;
  try {
    if (meta.yer === "cikti") anlik = ciktiKaydet(meta);
    else if (meta.geri_alma_kaydi === false) {
      anlik = (meta.git ? gitListele(meta) : null)
        ?? dosyaListele(meta, meta.git ? "git deposunda henüz commit yok; dosya listesi kullanıldı" : null);
    } else if (meta.git) anlik = gitKaydet(meta, anlikKlasoru) ?? kopyaKaydet(meta, anlikKlasoru, "git deposunda henüz commit yok; kopya kullanıldı");
    else anlik = kopyaKaydet(meta, anlikKlasoru);
  } catch (hata) {
    rmSync(anlikKlasoru, { recursive: true, force: true });
    throw hata;
  }
  anlik.is = isId;
  anlik.zaman = new Date().toISOString();
  atomikYaz(kayitYolu, anlik);
  return kayitOzeti(anlik);
}

/**
 * Hazırlık sırasında onay kartının "Geri alma" satırı için bilgi. Kayıt istenen git dışı klasörde kopyanın
 * büyüklüğünü ölçer ve sınırı aşarsa hata verir. Kayıt istenmeyen git deposunda kapsamdaki kaydedilmemiş ve
 * izlenmeyen dosyaları sayar, çünkü kayıt yokken bunlardaki değişiklikler geri alınamaz.
 */
export function geriAlmaOnBilgi(meta) {
  const head = meta.git ? gitHead(meta.proje_koku) : null;
  if (meta.geri_alma_kaydi) {
    if (head) return { tur: "git" };
    let dosya = 0;
    let bayt = 0;
    const cokBuyuk = (neden) => new KullanimHatasi(`klasör geri alma kaydı için çok büyük (${neden}); daha dar bir klasör seçin ya da kayıt almadan gönderin`);
    for (const g of dosyalariGez(meta.cd, { enFazla: KOPYA_DOSYA_SINIRI })) {
      if (g.tur === "sinir") throw cokBuyuk(`${KOPYA_DOSYA_SINIRI}'den fazla dosya`);
      if (g.tur !== "dosya") continue;
      dosya += 1;
      if (gizliDosyaMi(g.yol)) continue;
      try {
        const st = lstatSync(join(meta.cd, g.yol));
        if (st.size <= DOSYA_SINIRI) bayt += st.size;
      } catch { /* dosya bu arada silinmiş */ }
    }
    if (bayt > TOPLAM_SINIR) throw cokBuyuk(`yaklaşık ${Math.round(bayt / 1048576)} MB, sınır ${TOPLAM_SINIR / 1048576} MB`);
    return { tur: "kopya", dosya, bayt };
  }
  if (!head) return { tur: "liste" };
  const onEk = goreli(meta.proje_koku, meta.cd);
  const yollar = new Set([...kaydedilmemisleriListele(meta.proje_koku, head), ...izlenmeyenleriListele(meta.proje_koku)]);
  const kapsamda = [...yollar]
    .filter((y) => icinde(onEk, y) && desenEslesir(meta.izinli, kisalt(onEk, y)))
    .map((y) => kisalt(onEk, y))
    .sort();
  return { tur: "git_liste", kaydedilmemis: kapsamda.length, ornekler: kapsamda.slice(0, 5) };
}

// ---------------------------------------------------------------- fark

function izlenmeyenKarsilastir(anlik, kayitlar, yedekKlasoru, degisiklikler, kaynak = "onceden_vardi") {
  for (const k of kayitlar) {
    const durum = degisimDurumu(anlik.kok, k);
    if (!durum) continue;
    const yedekYolu = k.yedek && yedekKlasoru ? join(anlik.klasor, yedekKlasoru, k.yol) : null;
    const mutlak = join(anlik.kok, k.yol);
    let sayim = { eklenen: null, silinen: null };
    if (yedekYolu && !gizliDosyaMi(k.yol)) {
      sayim = durum === "silindi"
        ? { eklenen: 0, silinen: satirSay(yedekYolu) }
        : noIndexSayim(anlik.kok, yedekYolu, mutlak);
    }
    degisiklikler.push({
      yol: k.yol,
      islem: durum,
      kaynak,
      kayit: k,
      yedek_yolu: yedekYolu,
      // Önceden olmayan bir dosya oluştuysa silmek eski hâline döndürür; bağlantının hedefi kayıtlıdır.
      geri_alinabilir: Boolean(yedekYolu) || k.tur === "bag" || durum === "eklendi",
      neden: k.yedek === false ? k.neden : undefined,
      ...(durum === "eklendi" && !gizliDosyaMi(k.yol) ? { eklenen: satirSay(mutlak), silinen: 0 } : sayim),
    });
  }
}

function gitFark(anlik) {
  const { kok, kayit } = anlik;
  const ns = git(kok, ["diff", ...DIFF, "--name-status", "-z", kayit]).split("\0");
  const sayilar = numstatOku(git(kok, ["diff", ...DIFF, "--numstat", "-z", kayit]));
  const once = new Map(anlik.izlenmeyenler.map((k) => [k.yol, k]));
  // Kayıtsız modda iş öncesinde HEAD'den farklı olan dosyalar: Codex'in payı farktan ayrılamaz, listeyle bakılır.
  const kirli = new Set(anlik.kirli_yollar ?? []);
  const degisiklikler = [];
  const izlenenYollar = new Set();
  let indexEklemesi = false;
  for (let i = 0; i + 1 < ns.length; i += 2) {
    const kod = ns[i];
    const yol = ns[i + 1];
    if (!kod) break;
    if (once.has(yol)) {
      // Önceden izlenmeyen bir dosya staged alanına eklenmiş: dosyanın kendisi aşağıda karşılaştırılır.
      indexEklemesi = true;
      continue;
    }
    if (kirli.has(yol)) continue;
    const sayim = sayilar.get(yol) ?? {};
    izlenenYollar.add(yol);
    degisiklikler.push({
      yol,
      islem: kod[0] === "A" ? "eklendi" : kod[0] === "D" ? "silindi" : "degisti",
      kaynak: "izlenen",
      eklenen: sayim.eklenen ?? null,
      silinen: sayim.silinen ?? null,
    });
  }
  for (const yol of izlenmeyenleriListele(kok)) {
    if (once.has(yol)) continue;
    if (izlenenYollar.has(yol) || kirli.has(yol)) {
      // İzlenen bir dosya staged alanından çıkarılmış (git rm --cached). Yeni dosya sayılmaz, silinmez.
      indexEklemesi = true;
      continue;
    }
    degisiklikler.push({
      yol, islem: "eklendi", kaynak: "yeni_dosya", eklenen: gizliDosyaMi(yol) ? null : satirSay(join(kok, yol)), silinen: 0,
    });
  }
  izlenmeyenKarsilastir(anlik, once.values(), "yedek", degisiklikler);
  izlenmeyenKarsilastir(anlik, anlik.kirli_izlenenler ?? [], null, degisiklikler, "onceden_degismisti");
  const head = gitHead(kok);
  const indexDegisti = anlik.index_agaci
    ? git(kok, ["diff-index", "--cached", "--name-only", "-z", anlik.index_agaci]).split("\0").some(Boolean)
    : metinOzeti(git(kok, ["ls-files", "--stage", "-z"])) !== anlik.index_ozeti;
  return { degisiklikler, head_degisti: head !== anlik.head, index_degisti: indexEklemesi || indexDegisti };
}

function kopyaFark(anlik) {
  const once = new Map(anlik.dosyalar.map((k) => [k.yol, k]));
  const degisiklikler = [];
  for (const g of dosyalariGez(anlik.kok, { enFazla: 200_000 })) {
    if ((g.tur !== "dosya" && g.tur !== "bag") || once.has(g.yol)) continue;
    degisiklikler.push({
      yol: g.yol, islem: "eklendi", kaynak: "yeni_dosya",
      eklenen: gizliDosyaMi(g.yol) ? null : satirSay(join(anlik.kok, g.yol)), silinen: 0,
    });
  }
  izlenmeyenKarsilastir(anlik, once.values(), "kopya", degisiklikler);
  return { degisiklikler };
}

function ciktiFark(anlik) {
  const once = new Set(anlik.onceki ?? []);
  const degisiklikler = [];
  if (existsSync(anlik.kok)) {
    for (const g of dosyalariGez(anlik.kok, { enFazla: 200_000 })) {
      if ((g.tur !== "dosya" && g.tur !== "bag") || once.has(g.yol)) continue;
      degisiklikler.push({
        yol: g.yol, islem: "eklendi", kaynak: "cikti",
        eklenen: gizliDosyaMi(g.yol) ? null : satirSay(join(anlik.kok, g.yol)), silinen: 0,
      });
    }
  }
  return { degisiklikler };
}

function farkHesapla(anlik) {
  const sonuc = anlik.mod === "git" ? gitFark(anlik)
    : anlik.mod === "kopya" || anlik.mod === "liste" ? kopyaFark(anlik)
      : ciktiFark(anlik);
  const onEk = anlik.mod === "git" ? goreli(anlik.kok, anlik.cd) : "";
  for (const d of sonuc.degisiklikler) {
    d.ic = icinde(onEk, d.yol);
    d.gorunen = d.ic ? kisalt(onEk, d.yol) : d.yol;
    d.gizli = gizliDosyaMi(d.yol);
  }
  sonuc.degisiklikler.sort((a, b) => a.yol.localeCompare(b.yol));
  return sonuc;
}

// `git diff --no-index` başlığa verilen yolları yazar: yedeğin ve çalışma klasörünün mutlak yolları
// (a/<mutlak yol>/…). Başlıklar izlenen dosyalardaki gibi köke göre olsun: yamaya yerel yol girmez ve
// yama `git apply` ile uygulanabilir. Yalnızca ilk hunk'a kadarki başlık satırları değişir.
function basligiDuzelt(parca, yol) {
  const satirlar = parca.split("\n");
  for (let i = 0; i < satirlar.length; i += 1) {
    const s = satirlar[i];
    if (s.startsWith("@@") || s === "GIT binary patch") break;
    if (s.startsWith("diff --git ")) satirlar[i] = `diff --git ${gitYolu("a/", yol)} ${gitYolu("b/", yol)}`;
    else if (s.startsWith("--- ") && s !== "--- /dev/null") satirlar[i] = `--- ${gitYolu("a/", yol)}`;
    else if (s.startsWith("+++ ") && s !== "+++ /dev/null") satirlar[i] = `+++ ${gitYolu("b/", yol)}`;
  }
  return satirlar.join("\n");
}

// git, çift tırnak, ters bölü ya da kontrol karakteri içeren yolları C biçiminde tırnaklar (core.quotepath=off).
function gitYolu(onEk, yol) {
  const tam = onEk + yol;
  if (!/["\\\x00-\x1f\x7f]/.test(tam)) return tam;
  const kacis = { '"': '\\"', "\\": "\\\\", "\t": "\\t", "\n": "\\n", "\r": "\\r", "\b": "\\b", "\f": "\\f", "\v": "\\v", "\x07": "\\a" };
  const kac = (c) => kacis[c] ?? (c < " " || c === "\x7f" ? `\\${c.charCodeAt(0).toString(8).padStart(3, "0")}` : c);
  return `"${[...tam].map(kac).join("")}"`;
}

function yamaOlustur(anlik, degisiklikler) {
  const parcalar = [];
  const ic = degisiklikler.filter((d) => d.ic && !d.gizli);
  if (anlik.mod === "git") {
    const izlenen = ic.filter((d) => d.kaynak === "izlenen").map((d) => d.yol);
    for (let i = 0; i < izlenen.length; i += 200) {
      parcalar.push(git(anlik.kok, ["diff", ...DIFF, "--binary", anlik.kayit, "--", ...izlenen.slice(i, i + 200)], { ortam: LITERAL }));
    }
  }
  let sayi = 0;
  for (const d of ic) {
    if (d.kaynak === "izlenen") continue;
    if (sayi >= YAMA_DOSYA_SINIRI) break;
    const simdiki = join(anlik.kok, d.yol);
    const once = d.islem === "eklendi" ? "/dev/null" : d.yedek_yolu;
    const sonra = d.islem === "silindi" ? "/dev/null" : simdiki;
    if (!once) continue;
    const parca = git(anlik.kok, ["diff", ...DIFF, "--no-index", "--binary", "--", once, sonra], { kabul: [0, 1] });
    parcalar.push(basligiDuzelt(parca, d.yol));
    sayi += 1;
  }
  const yol = join(anlik.klasor, "fark.patch");
  writeFileSync(yol, parcalar.join(""), "utf8");
  return yol;
}

function ozetCikar(anlik, sonuc, desenler, ayarlar) {
  const ic = sonuc.degisiklikler.filter((d) => d.ic);
  const dis = sonuc.degisiklikler.filter((d) => !d.ic);
  const topla = (alan) => ic.reduce((toplam, d) => toplam + (d[alan] ?? 0), 0);
  const eklenen = topla("eklenen");
  const silinen = topla("silinen");
  const kapsamDisi = anlik.mod === "cikti" || !desenler.length
    ? []
    : ic.filter((d) => !desenEslesir(desenler, d.gorunen)).map((d) => d.gorunen);
  return {
    mod: anlik.mod,
    ...(anlik.mod !== "cikti" ? { geri_alma_kaydi: anlik.geri_alma_kaydi !== false } : {}),
    calisma_klasoru: anlik.cd ?? anlik.kok,
    dosya_sayisi: ic.length,
    eklenen,
    silinen,
    buyuk: ic.length > ayarlar.buyuk_cikti.dosya || eklenen + silinen > ayarlar.buyuk_cikti.satir,
    degisiklikler: ic.map((d) => ({
      yol: d.gorunen,
      islem: d.islem,
      eklenen: d.eklenen,
      silinen: d.silinen,
      ...(d.kaynak === "onceden_vardi" ? { onceden_vardi: true } : {}),
      ...(d.kaynak === "onceden_degismisti" ? { onceden_degismisti: true } : {}),
      ...(d.gizli ? { gizli_dosya: true } : {}),
      ...(d.geri_alinabilir === false ? { geri_alinamaz: d.neden ?? "yedek_yok" } : {}),
    })),
    geri_alinamaz_sayisi: ic.filter((d) => d.geri_alinabilir === false).length,
    kapsam_disi: kapsamDisi,
    gizli_dosya_degisiklikleri: ic.filter((d) => d.gizli).map((d) => d.gorunen),
    calisma_klasoru_disi: dis.map((d) => d.yol),
    head_degisti: Boolean(sonuc.head_degisti),
    index_degisti: Boolean(sonuc.index_degisti),
  };
}

function listeyiKisalt(ozet, tamListeYolu) {
  if (ozet.degisiklikler.length <= LISTE_SINIRI) return ozet;
  return {
    ...ozet,
    degisiklikler: ozet.degisiklikler.slice(0, LISTE_SINIRI),
    liste_kesildi: { gosterilen: LISTE_SINIRI, toplam: ozet.degisiklikler.length, tam_liste: tamListeYolu },
  };
}

export function fark(isId, { izinli } = {}) {
  const { klasor, meta } = isKaydiOku(isId);
  const anlik = anlikOku(klasor);
  const { ayarlar } = ayarlariOku();
  const sonuc = farkHesapla(anlik);
  const desenler = izinli?.length ? izinli : meta.izinli ?? [];
  const ozet = ozetCikar(anlik, sonuc, desenler, ayarlar);
  ozet.yama = yamaOlustur(anlik, sonuc.degisiklikler);
  const tamListe = join(anlik.klasor, "fark.json");
  atomikYaz(tamListe, ozet);
  // relay son farkı kendi içinden çıkarır; o sırada çalışan süreç relay'in kendisidir, ara durum değildir.
  if (isCalisiyorMu(meta) && meta.calisan_pid !== process.pid) ozet.uyari = "iş hâlâ çalışıyor; bu fark ara durumdur";
  return listeyiKisalt(ozet, tamListe);
}

// ---------------------------------------------------------------- geri al

function bilinenKlasorler(anlik) {
  const bilinen = new Set();
  const ekle = (yol) => ustKlasorler(yol).forEach((k) => bilinen.add(k));
  if (anlik.mod === "git") {
    for (const k of git(anlik.kok, ["ls-tree", "-r", "-d", "--name-only", "-z", anlik.kayit]).split("\0")) if (k) bilinen.add(k);
    anlik.izlenmeyenler.forEach((k) => ekle(k.yol));
    (anlik.kirli_yollar ?? []).forEach(ekle);
  } else if (anlik.mod === "kopya" || anlik.mod === "liste") {
    anlik.dosyalar.forEach((k) => ekle(k.yol));
    for (const k of anlik.atlanan_klasorler ?? []) {
      bilinen.add(k);
      ekle(k);
    }
  }
  return bilinen;
}

function bosKlasorleriKaldir(anlik, silinenler) {
  const onEk = anlik.mod === "git" ? goreli(anlik.kok, anlik.cd) : "";
  const bilinen = bilinenKlasorler(anlik);
  const kayitZamani = Date.parse(anlik.zaman);
  const adaylar = new Set();
  for (const yol of silinenler) {
    for (const k of ustKlasorler(yol)) if (k !== onEk && icinde(onEk, k)) adaylar.add(k);
  }
  const kaldirilan = [];
  for (const k of [...adaylar].sort((a, b) => b.length - a.length)) {
    if (bilinen.has(k)) continue;
    try {
      const st = lstatSync(join(anlik.kok, k));
      if (!st.isDirectory()) continue;
      // Oluşturulma zamanı biliniyorsa kayıttan önce var olan boş klasörler korunur.
      if (st.birthtimeMs > 0 && Number.isFinite(kayitZamani) && st.birthtimeMs < kayitZamani - 1000) continue;
      if (readdirSync(join(anlik.kok, k)).length === 0) {
        rmdirSync(join(anlik.kok, k));
        kaldirilan.push(kisalt(onEk, k));
      }
    } catch { /* klasör yok ya da boş değil */ }
  }
  return kaldirilan;
}

function yerineKoy(kaynak, hedef, mod) {
  mkdirSync(dirname(hedef), { recursive: true });
  try {
    const st = lstatSync(hedef);
    if (st.isDirectory()) rmSync(hedef, { recursive: true, force: true });
    else if (st.isSymbolicLink()) unlinkSync(hedef);
  } catch { /* hedef yok */ }
  copyFileSync(kaynak, hedef);
  if (mod) chmodSync(hedef, mod);
}

const yolEslesir = (yollar, yol) => yollar.some((y) => {
  const temiz = y.replace(/^\.\//, "").replace(/\/+$/, "");
  return yol === temiz || yol.startsWith(`${temiz}/`);
});

export function geriAl(isId, { onay = false, yollar = [] } = {}) {
  const { klasor, meta } = isKaydiOku(isId);
  if (isCalisiyorMu(meta)) {
    throw new KullanimHatasi("iş hâlâ çalışıyor; önce bitmesini bekleyin ya da `relay.mjs durdur` ile durdurun");
  }
  const anlik = anlikOku(klasor);
  const once = farkHesapla(anlik);
  const secili = (d) => d.ic && (!yollar.length || yolEslesir(yollar, d.gorunen));
  const ic = once.degisiklikler.filter(secili);
  if (yollar.length && !ic.length) throw new KullanimHatasi("verilen yollarda geri alınacak değişiklik yok");
  const plan = { git_kaydindan: [], yedekten: [], baglar: [], silinecek: [], geri_alinamayan: [] };
  for (const d of ic) {
    if (anlik.mod === "cikti" || d.islem === "eklendi") plan.silinecek.push(d);
    else if (d.kaynak === "izlenen") plan.git_kaydindan.push(d);
    else if (d.kayit?.tur === "bag") plan.baglar.push(d);
    else if (d.yedek_yolu) plan.yedekten.push(d);
    else plan.geri_alinamayan.push(d);
  }
  const gorunen = (liste) => liste.map((d) => d.gorunen);
  const disarida = once.degisiklikler.filter((d) => !d.ic).map((d) => d.yol);
  const uyarilar = [];
  if (once.head_degisti) uyarilar.push("HEAD değişmiş (bir commit atılmış olabilir); geri alma HEAD'e dokunmaz. `git log` ile bakın.");
  if (once.index_degisti) uyarilar.push("Staged alanı değişmiş; geri alma staged alanına dokunmaz. `git status` ile bakın.");
  if (disarida.length) uyarilar.push("Çalışma klasörü dışında değişiklik var; bunlara dokunulmaz.");
  if (!onay) {
    let not = "Geri alma, iş başladığından beri bu klasörde yapılan bütün değişiklikleri (kullanıcınınkiler dahil) kayda döndürür.";
    if (anlik.geri_alma_kaydi === false) {
      not = anlik.mod === "git"
        ? "Geri alma kaydı alınmadı: Codex'in yeni oluşturduğu dosyalar silinir, iş öncesinde temiz olan izlenen dosyalar son commit'teki hâline döner (iş sırasında bu dosyalarda kullanıcının yaptıkları dahil). Önceden değişmiş ve izlenmeyen dosyalardaki değişiklikler geri alınamaz."
        : "Geri alma kaydı alınmadı: yalnızca Codex'in yeni oluşturduğu dosyalar silinir. Değişen ve silinen dosyalar geri alınamaz.";
    }
    return {
      onay_gerekli: true,
      mod: anlik.mod,
      ...(anlik.mod !== "cikti" ? { geri_alma_kaydi: anlik.geri_alma_kaydi !== false } : {}),
      plan: {
        geri_yuklenecek: [...gorunen(plan.git_kaydindan), ...gorunen(plan.yedekten), ...gorunen(plan.baglar)],
        silinecek: gorunen(plan.silinecek),
        geri_alinamayan: plan.geri_alinamayan.map((d) => ({ yol: d.gorunen, neden: d.neden ?? "yedek_yok" })),
        calisma_klasoru_disi: disarida,
      },
      not,
      uyarilar,
    };
  }
  if (anlik.mod === "cikti" && !yollar.length) {
    if (existsSync(anlik.kok)) {
      const korunan = new Set((anlik.onceki ?? []).map((yol) => yol.split("/")[0]));
      for (const ad of readdirSync(anlik.kok)) {
        if (!korunan.has(ad)) rmSync(join(anlik.kok, ad), { recursive: true, force: true });
      }
      if (anlik.olusturuldu && readdirSync(anlik.kok).length === 0) rmdirSync(anlik.kok);
    }
    const kalan = existsSync(anlik.kok) ? ciktiFark(anlik).degisiklikler.map((d) => d.yol) : [];
    return { mod: "cikti", silinen: plan.silinecek.length, kalan, dogrulama_tamam: kalan.length === 0, uyarilar };
  }
  // Bir adım başarısız olsa da diğerleri denenir; sonunda fark yeniden çıkarılıp kalanlar bildirilir.
  const hatalar = [];
  const dene = (yol, islem) => {
    try {
      islem();
    } catch (hata) {
      hatalar.push({ yol, hata: String(hata?.message ?? hata).slice(0, 300) });
    }
  };
  if (plan.git_kaydindan.length) {
    dene("(git restore)", () => git(anlik.kok, [
      "restore", `--source=${anlik.kayit}`, "--worktree", "--pathspec-from-file=-", "--pathspec-file-nul",
    ], { girdi: plan.git_kaydindan.map((d) => d.yol).join("\0"), ortam: LITERAL }));
  }
  for (const d of plan.yedekten) dene(d.gorunen, () => yerineKoy(d.yedek_yolu, join(anlik.kok, d.yol), d.kayit.mod));
  for (const d of plan.baglar) {
    dene(d.gorunen, () => {
      const hedef = join(anlik.kok, d.yol);
      rmSync(hedef, { recursive: true, force: true });
      mkdirSync(dirname(hedef), { recursive: true });
      symlinkSync(d.kayit.hedef, hedef);
    });
  }
  for (const d of plan.silinecek) dene(d.gorunen, () => rmSync(join(anlik.kok, d.yol), { recursive: true, force: true }));
  const kaldirilanKlasorler = bosKlasorleriKaldir(anlik, plan.silinecek.map((d) => d.yol));
  const sonra = farkHesapla(anlik);
  const alinamayan = new Set(plan.geri_alinamayan.map((d) => d.yol));
  const kalan = sonra.degisiklikler.filter((d) => secili(d) && !alinamayan.has(d.yol)).map((d) => d.gorunen);
  return {
    mod: anlik.mod,
    ...(yollar.length ? { secili_yollar: yollar } : {}),
    geri_yuklenen: plan.git_kaydindan.length + plan.yedekten.length + plan.baglar.length,
    silinen: plan.silinecek.length,
    kaldirilan_bos_klasorler: kaldirilanKlasorler,
    geri_alinamayan: plan.geri_alinamayan.map((d) => ({ yol: d.gorunen, neden: d.neden ?? "yedek_yok" })),
    hatalar,
    kalan,
    dogrulama_tamam: kalan.length === 0 && hatalar.length === 0,
    uyarilar,
  };
}

// ---------------------------------------------------------------- komut satırı

async function ana() {
  const [komut, ...geri] = process.argv.slice(2);
  const a = argumanlar(geri, { degerli: ["is"], coklu: ["izinli", "yol"], bayraklar: ["onay"] });
  if (!a.is) throw new KullanimHatasi("--is <iş-kimliği> gerekli");
  if (komut === "kaydet") yazdir(kaydet(a.is));
  else if (komut === "fark") yazdir(fark(a.is, { izinli: a.izinli }));
  else if (komut === "geri-al") yazdir(geriAl(a.is, { onay: Boolean(a.onay), yollar: a.yol ?? [] }));
  else throw new KullanimHatasi("komut: kaydet | fark | geri-al");
}

function dogrudanCalisiyor() {
  try {
    return Boolean(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (dogrudanCalisiyor()) calistirAna(ana);
