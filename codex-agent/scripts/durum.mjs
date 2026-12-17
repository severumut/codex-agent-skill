#!/usr/bin/env node
// codex-agent · scripts/durum.mjs
//
// Codex'in kurulumunu, kotasını, model kataloğunu, işleri ve geçmişi gösterir. Yalnızca okur:
// Codex'e iş göndermez, kotadan harcamaz, Codex'in ayarlarına dokunmaz.
//
// Kullanım:
//   node durum.mjs                               kısa özet: kurulum, kota, çalışan işler
//   node durum.mjs --kontrol                     kurulum kontrolü (Node, Codex, giriş, git, veri klasörü)
//   node durum.mjs --kota                        kota ayrıntısı
//   node durum.mjs --katalog [--yenile] [--tum]  model aileleri, güncel modeller, başlangıç tablosu
//   node durum.mjs --isler [--hepsi]             son işler (varsayılan 20)
//   node durum.mjs --is <id>                     bir işin turları ve çalışıyorsa ilerlemesi
//   node durum.mjs --gecmis [--gun <n>]          model ve iş türüne göre özet, kalibrasyon zamanı
//   node durum.mjs --ayarlar                     geçerli ayarlar ve uyarılar
//
// Seçenekler birleştirilebilir. "modeller" komutu: --katalog --yenile --gecmis

import { spawnSync } from "node:child_process";
import { accessSync, constants, existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AILELER, CODEX, EN_DUSUK_CODEX, IS_ID, KullanimHatasi, SURUM, VARSAYILAN_AYARLAR, VERI_KOK, YALIN_DEGER,
  argumanlar, ayarlariOku, calistirAna, codexSurumu, gecmisiOku, isCalisiyorMu, isKaydiOku, jsonOku, katalogOku,
  katalogOnbellegi, kisaYol, kotaMetni, kotaOku, sirlariGizle, sureMetni, surumKarsilastir, temizOrtam,
  veriKokuHazirla, yazdir,
} from "./ortak.mjs";

const SEMA_YOLU = fileURLToPath(new URL("../references/rapor-semasi.json", import.meta.url));

// İş türüne göre başlangıç seçimi. Model adı değil aile yazılır; güncel model kimliği katalogdan gelir.
// Kullanıcının onayladığı kalibrasyon değişiklikleri ayarlar.json'daki model_duzeltmeleri'nde durur.
const BASLANGIC_TABLOSU = [
  { is: "angarya", aile: "luna", duzey: "low", not: "kalite yetmezse medium" },
  { is: "gunluk_kod", aile: "sol", duzey: "medium" },
  { is: "zor_kod", aile: "sol", duzey: "high", zorsa: { aile: "astra", duzey: "high" } },
  { is: "arastirma", aile: "sol", duzey: "high", zorsa: { aile: "astra", duzey: "high" }, not: "web araması açık" },
  { is: "danisma", aile: "astra", duzey: "high", not: "ikinci görüş, review, mimari karar, zor hata ayıklama" },
  { is: "gorsel", aile: "terra", duzey: "medium" },
  { is: "buyuk_baglam", aile: "sol", duzey: "medium", not: "200K tokeni aşan bağlam: bağlam penceresi büyük olan sol ya da terra" },
];

const kisa = (metin, n) => {
  const m = String(metin ?? "").replace(/\s+/g, " ").trim();
  return m.length > n ? `${m.slice(0, n - 1)}…` : m;
};

// ---------------------------------------------------------------- kurulum kontrolü

function kontrol() {
  const sorunlar = [];
  const uyarilar = [];
  const node = process.versions.node;
  const nodeTamam = surumKarsilastir(node, "18.0.0") >= 0;
  if (!nodeTamam) sorunlar.push(`Node.js ${node} eski; 18 ya da üstü gerekli`);
  const codex = codexSurumu();
  let giris = "bilinmiyor";
  if (!codex.var) {
    sorunlar.push("Codex CLI bulunamadı. Kurulum: `npm install -g @openai/codex` (diğer yöntemler: https://github.com/openai/codex)");
  } else if (!codex.calisiyor) {
    sorunlar.push(`codex komutu çalışmadı: ${kisa(sirlariGizle(codex.hata ?? ""), 200)}`);
  } else {
    if (codex.dogrulanmis_surum === false) {
      uyarilar.push(`Codex ${codex.surum}, skill'in denendiği en eski sürümden (${EN_DUSUK_CODEX}) eski; Codex'i güncelleyin`);
    }
    // Yalnızca çıkış koduna bakılır; komutun çıktısı (hesap bilgisi olabilir) okunmaz.
    const r = spawnSync(CODEX, ["login", "status"], { stdio: "ignore", timeout: 30_000, killSignal: "SIGKILL", env: temizOrtam() });
    if (!r.error) giris = r.status === 0 ? "var" : "yok";
    if (giris === "yok") sorunlar.push("Codex'e giriş yapılmamış: bir terminalde `codex login` çalıştırın");
    if (giris === "bilinmiyor") uyarilar.push("Codex giriş durumu okunamadı");
  }
  const g = spawnSync("git", ["--version"], { encoding: "utf8", timeout: 10_000 });
  const gitSurum = g.status === 0 ? /(\d+\.\d+(?:\.\d+)?)/.exec(g.stdout)?.[1] ?? "?" : null;
  if (!gitSurum) sorunlar.push("git bulunamadı; git depolarında fark ve geri alma için gerekli");
  let yazilabilir = true;
  try {
    veriKokuHazirla();
    accessSync(VERI_KOK, constants.W_OK);
  } catch {
    yazilabilir = false;
    sorunlar.push(`veri klasörüne yazılamıyor: ${kisaYol(VERI_KOK)}`);
  }
  if (!existsSync(SEMA_YOLU)) sorunlar.push("references/rapor-semasi.json bulunamadı; skill eksik kurulmuş");
  uyarilar.push(...ayarlariOku().uyarilar);
  return {
    tamam: sorunlar.length === 0,
    skill_surumu: SURUM,
    node: { surum: node, tamam: nodeTamam },
    codex: { var: codex.var, surum: codex.surum ?? null, denenmis_surum_ve_ustu: codex.dogrulanmis_surum ?? null },
    giris,
    git: gitSurum,
    veri_klasoru: { yol: kisaYol(VERI_KOK), yazilabilir },
    sorunlar,
    uyarilar,
  };
}

// ---------------------------------------------------------------- model kataloğu

function baslangicTablosu(katalog, ayarlar) {
  const uyarilar = [];
  const duzeltmeler = ayarlar.model_duzeltmeleri ?? {};
  const guncel = (aile) => katalog?.aileler?.[aile]?.guncel ?? null;
  const satirlar = BASLANGIC_TABLOSU.map((satir) => {
    let { aile, duzey } = satir;
    let kaynak = "varsayilan";
    const d = duzeltmeler[satir.is];
    if (d !== undefined) {
      if (d && AILELER.includes(d.aile) && typeof d.duzey === "string" && YALIN_DEGER.test(d.duzey)) {
        ({ aile, duzey } = d);
        kaynak = "kalibrasyon";
      } else uyarilar.push(`model_duzeltmeleri.${satir.is} geçersiz ({aile, duzey} bekleniyor); varsayılan kullanıldı`);
    }
    const sonuc = { is: satir.is, aile, duzey, model: guncel(aile), kaynak };
    if (satir.zorsa) sonuc.zorsa = { ...satir.zorsa, model: guncel(satir.zorsa.aile) };
    if (satir.not) sonuc.not = satir.not;
    if (!sonuc.model) uyarilar.push(`${aile} ailesinden güncel model yok; ${satir.is} için başka aile seçin`);
    return sonuc;
  });
  for (const ad of Object.keys(duzeltmeler)) {
    if (!BASLANGIC_TABLOSU.some((s) => s.is === ad)) uyarilar.push(`model_duzeltmeleri.${ad}: bilinmeyen iş türü`);
  }
  return { satirlar, uyarilar };
}

function modelOzeti(m) {
  if (!m) return null;
  return {
    id: m.id,
    ad: m.ad,
    aciklama: m.aciklama,
    baglam: m.baglam,
    varsayilan_duzey: m.varsayilan_duzey,
    duzeyler: m.duzeyler,
    hizli_katman: m.hizli_katmanlar?.length ? m.hizli_katmanlar.map((t) => t.aciklama || t.ad).join(" / ") : null,
  };
}

async function katalog({ yenile, tum, ayarlar }) {
  const k = await katalogOku({ yenile, ayarlar });
  if (k.durum !== "tamam") {
    return { durum: k.durum, aciklama: k.durum === "codex_yok" ? "Codex CLI bulunamadı" : "model kataloğu okunamadı" };
  }
  const bul = (id) => k.modeller.find((m) => m.id === id);
  const aileler = Object.fromEntries(AILELER.map((aile) => {
    const a = k.aileler?.[aile];
    return [aile, a ? { guncel: modelOzeti(bul(a.guncel)), digerleri: a.digerleri } : null];
  }));
  const tablo = baslangicTablosu(k, ayarlar);
  const sonuc = {
    durum: "tamam",
    okundu: k.okundu,
    onbellekten: Boolean(k.onbellekten),
    kaynak: k.kaynak,
    aileler,
    baslangic_tablosu: tablo.satirlar,
    emekliye_ayrilacaklar: k.emekliye_ayrilacaklar ?? [],
    uyarilar: [...(k.uyari ? [k.uyari] : []), ...tablo.uyarilar],
  };
  if (tum) {
    sonuc.tum_modeller = k.modeller.map((m) => ({
      id: m.id, gorunur: m.gorunur, baglam: m.baglam, duzeyler: m.duzeyler, emeklilik: m.emeklilik,
    }));
  }
  return sonuc;
}

// ---------------------------------------------------------------- işler

function gercekDurum(meta) {
  if (meta.durum === "calisiyor" && !isCalisiyorMu(meta)) return "yarim_kaldi";
  return meta.durum;
}

function isSatiri(meta) {
  const son = meta.turlar?.at(-1);
  return {
    is: meta.is,
    baslik: meta.baslik,
    fiil: meta.fiil,
    tur: meta.tur,
    model: son?.model ?? meta.model,
    duzey: son?.duzey ?? meta.duzey,
    yer: meta.yer,
    durum: gercekDurum(meta),
    tur_sayisi: meta.turlar?.length ?? 0,
    karar: meta.karar?.karar ?? null,
    olusturma: meta.olusturma,
  };
}

function isListesi({ hepsi }) {
  const kok = join(VERI_KOK, "isler");
  if (!existsSync(kok)) return [];
  const adlar = readdirSync(kok).filter((a) => IS_ID.test(a)).sort().reverse();
  return (hepsi ? adlar : adlar.slice(0, 20)).map((ad) => {
    const meta = jsonOku(join(kok, ad, "is.json"));
    return meta ? isSatiri(meta) : { is: ad, durum: "bozuk" };
  });
}

function ilerleme(klasor, tur, meta) {
  let olaySayisi = 0;
  let sonOlay = null;
  let sonKomut = null;
  let sonMesaj = null;
  try {
    const satirlar = readFileSync(join(klasor, `tur-${tur.no}`, "olaylar.jsonl"), "utf8").split("\n").filter(Boolean);
    olaySayisi = satirlar.length;
    for (const satir of satirlar.slice(-200).reverse()) {
      let o;
      try { o = JSON.parse(satir); } catch { continue; }
      sonOlay ??= o.type ?? null;
      const oge = o.item;
      if (!sonKomut && oge?.type === "command_execution") {
        sonKomut = kisa(sirlariGizle(Array.isArray(oge.command) ? oge.command.join(" ") : oge.command ?? ""), 160);
      }
      if (!sonMesaj && (oge?.type === "agent_message" || oge?.type === "reasoning") && oge.text) {
        sonMesaj = kisa(sirlariGizle(oge.text), 300);
      }
      if (sonOlay && sonKomut && sonMesaj) break;
    }
  } catch { /* olay dosyası henüz yok */ }
  const gecen = tur.baslangic ? (Date.now() - Date.parse(tur.baslangic)) / 1000 : null;
  return {
    olay_sayisi: olaySayisi,
    son_olay: sonOlay,
    son_komut: sonKomut,
    son_mesaj: sonMesaj,
    gecen: sureMetni(gecen),
    sure_siniri: `${meta.sure_dk} dakika`,
  };
}

function isAyrinti(id) {
  const { klasor, meta } = isKaydiOku(id);
  const durum = gercekDurum(meta);
  const turlar = (meta.turlar ?? []).map((t) => {
    const sonuc = join(klasor, `tur-${t.no}`, "sonuc.json");
    return {
      no: t.no,
      model: t.model,
      duzey: t.duzey,
      durum: t.durum,
      sure: sureMetni(t.sure_sn),
      hata_turu: t.hata_turu ?? null,
      sonuc: existsSync(sonuc) ? sonuc : null,
    };
  });
  const son = meta.turlar?.at(-1);
  const sonuc = {
    ...isSatiri(meta),
    cd: meta.cd,
    cikti: meta.cikti,
    izinli: meta.izinli,
    denetim: meta.denetim,
    web: meta.web,
    internet: meta.internet,
    turlar,
    klasor,
  };
  if (durum === "calisiyor" && son) sonuc.ilerleme = ilerleme(klasor, son, meta);
  if (durum === "yarim_kaldi") {
    sonuc.not = "relay beklenmedik biçimde sonlanmış. `relay.mjs durdur` geride kalan Codex sürecini durdurur; `anlik.mjs fark` değişiklikleri gösterir.";
  }
  return sonuc;
}

// ---------------------------------------------------------------- geçmiş

const ortalama = (dizi) => (dizi.length ? Math.round((dizi.reduce((a, b) => a + b, 0) / dizi.length) * 10) / 10 : null);

function kotaFarklari(kayit) {
  const once = kayit.kota_once?.pencereler ?? [];
  const sonra = kayit.kota_sonra?.pencereler ?? [];
  const farklar = {};
  for (const p of once) {
    const s = sonra.find((x) => x.ad === p.ad);
    // Pencere iş sırasında sıfırlandıysa fark eksi çıkar; o kayıt ortalamaya girmez.
    if (s && s.yuzde >= p.yuzde) farklar[p.ad] = s.yuzde - p.yuzde;
  }
  return farklar;
}

function ozetle(liste) {
  const tamam = liste.filter((t) => t.durum === "tamamlandi");
  const kota = {};
  for (const t of liste) for (const [ad, fark] of Object.entries(kotaFarklari(t))) (kota[ad] ||= []).push(fark);
  return {
    tur: liste.length,
    is: new Set(liste.map((t) => t.is)).size,
    basari_yuzdesi: liste.length ? Math.round((100 * tamam.length) / liste.length) : null,
    ort_sure: sureMetni(ortalama(liste.map((t) => t.sure_sn).filter(Number.isFinite))),
    ort_kota_artisi: Object.fromEntries(Object.entries(kota).map(([ad, d]) => [ad, ortalama(d)])),
    ort_cikti_token: ortalama(liste.map((t) => t.kullanim?.cikti).filter(Number.isFinite)),
    ort_akil_yurutme_token: ortalama(liste.map((t) => t.kullanim?.akil_yurutme).filter(Number.isFinite)),
  };
}

function grupla(liste, anahtar) {
  const gruplar = new Map();
  for (const ogeler of liste) {
    const a = anahtar(ogeler) ?? "?";
    if (!gruplar.has(a)) gruplar.set(a, []);
    gruplar.get(a).push(ogeler);
  }
  return Object.fromEntries([...gruplar].map(([a, l]) => [a, ozetle(l)]));
}

function say(liste, anahtar) {
  const sayilar = {};
  for (const o of liste) {
    const a = anahtar(o);
    if (a) sayilar[a] = (sayilar[a] ?? 0) + 1;
  }
  return sayilar;
}

function kalibrasyonDurumu(turlar, ayarlar) {
  const son = ayarlar.kalibrasyon_tarihi ? Date.parse(ayarlar.kalibrasyon_tarihi) : null;
  const sonrasi = turlar.filter((t) => son === null || Date.parse(t.zaman) > son);
  const isSayisi = new Set(sonrasi.map((t) => t.is)).size;
  const gecenGun = son === null ? null : Math.floor((Date.now() - son) / 86_400_000);
  return {
    son_kalibrasyon: ayarlar.kalibrasyon_tarihi,
    o_gunden_beri_is: isSayisi,
    gecen_gun: gecenGun,
    oneri_zamani: isSayisi >= 10 && (son === null || gecenGun >= 30),
  };
}

function gecmis({ gun, ayarlar }) {
  const tum = gecmisiOku();
  const sinir = gun ? Date.now() - gun * 86_400_000 : null;
  const kayitlar = sinir ? tum.filter((k) => Date.parse(k.zaman) >= sinir) : tum;
  const turlar = kayitlar.filter((k) => k.olay === "tur");
  const kararlar = kayitlar.filter((k) => k.olay === "karar");
  return {
    donem: gun ? `son ${gun} gün` : "tümü",
    is_sayisi: new Set(turlar.map((t) => t.is)).size,
    tur_sayisi: turlar.length,
    duzeltme_turu_sayisi: turlar.filter((t) => t.tur_no > 1).length,
    model_ve_duzey: grupla(turlar, (t) => `${t.model} · ${t.duzey}`),
    fiil: grupla(turlar, (t) => t.fiil),
    is_turu: grupla(turlar, (t) => t.tur),
    kararlar: say(kararlar, (k) => k.karar),
    karar_nedenleri: say(kararlar, (k) => k.neden),
    hata_turleri: say(turlar, (t) => t.hata_turu),
    kalibrasyon: kalibrasyonDurumu(tum.filter((k) => k.olay === "tur"), ayarlar),
    not: "Kota artışı aynı anda çalışan başka Codex kullanımını da içerebilir; eğilim olarak okuyun.",
  };
}

// ---------------------------------------------------------------- özet

async function ozet(ayarlar) {
  const k = kontrol();
  const kota = k.codex.var && k.giris !== "yok" ? await kotaOku(ayarlar) : null;
  const onbellek = katalogOnbellegi();
  return {
    kurulum: { tamam: k.tamam, codex: k.codex.surum, giris: k.giris, sorunlar: k.sorunlar, uyarilar: k.uyarilar },
    kota: kota
      ? { seviye: kota.seviye, metin: kotaMetni(kota), acilis_yerel: kota.acilis_yerel ?? null, ...(kota.neden ? { neden: kota.neden } : {}) }
      : null,
    calisan_isler: isListesi({ hepsi: true }).filter((i) => ["calisiyor", "yarim_kaldi"].includes(i.durum)),
    katalog: onbellek?.okundu
      ? { okundu: onbellek.okundu, yas_saat: Math.round((Date.now() - Date.parse(onbellek.okundu)) / 3_600_000) }
      : null,
    kalibrasyon: kalibrasyonDurumu(gecmisiOku().filter((x) => x.olay === "tur"), ayarlar),
  };
}

// ---------------------------------------------------------------- komut satırı

async function ana() {
  const a = argumanlar(process.argv.slice(2), {
    degerli: ["is", "gun"],
    bayraklar: ["kontrol", "kota", "katalog", "yenile", "tum", "isler", "hepsi", "gecmis", "ayarlar"],
  });
  if (a._.length) throw new KullanimHatasi(`beklenmeyen argüman: ${a._[0]}`);
  const { ayarlar } = ayarlariOku();
  const bolumVar = ["kontrol", "kota", "katalog", "yenile", "tum", "isler", "hepsi", "is", "gecmis", "gun", "ayarlar"]
    .some((b) => a[b] !== undefined);
  if (!bolumVar) {
    yazdir(await ozet(ayarlar));
    return;
  }
  let gun = null;
  if (a.gun !== undefined) {
    gun = Number(a.gun);
    if (!Number.isInteger(gun) || gun < 1 || gun > 3650) throw new KullanimHatasi("--gun 1 ile 3650 arasında bir tamsayı olmalı");
  }
  const cikti = {};
  if (a.kontrol) cikti.kontrol = kontrol();
  if (a.kota) {
    const k = await kotaOku(ayarlar);
    cikti.kota = { ...k, metin: kotaMetni(k), kota_dolunca: ayarlar.kota_dolunca };
  }
  if (a.katalog || a.yenile || a.tum) cikti.katalog = await katalog({ yenile: Boolean(a.yenile), tum: Boolean(a.tum), ayarlar });
  if (a.isler || a.hepsi) cikti.isler = isListesi({ hepsi: Boolean(a.hepsi) });
  if (a.is) cikti.is = isAyrinti(a.is);
  if (a.gecmis || gun) cikti.gecmis = gecmis({ gun, ayarlar });
  if (a.ayarlar) {
    const { ayarlar: gecerli, uyarilar, dosya, dosya_var: dosyaVar } = ayarlariOku();
    cikti.ayarlar = { dosya, dosya_var: dosyaVar, gecerli, varsayilanlar: VARSAYILAN_AYARLAR, uyarilar };
  }
  yazdir(cikti);
}

calistirAna(ana);
