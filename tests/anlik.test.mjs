// Kayıt, dosya listesi, fark ve geri alma: kayıtlı (git, kopya) ve kayıtsız (git listesi, liste) modlar, çıktı modu.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { dosyalariYaz, ortamHazirla, oku } from "./yardimci.mjs";

const MODEL = ["--model", "gpt-9-sol", "--duzey", "medium"];

function hazirla(o, ek) {
  const h = o.calistir("relay.mjs", ["hazirla", "--fiil", "yaptir", ...MODEL, "--baslik", "anlık testi", ...ek]);
  assert.equal(h.kod, 0, h.stdout);
  return h.json;
}

function codexGibiDegistir(klasor) {
  writeFileSync(join(klasor, "degistir.txt"), `${oku(join(klasor, "degistir.txt"))}codex satırı\n`);
  rmSync(join(klasor, "silinecek.txt"));
  mkdirSync(join(klasor, "yeni"), { recursive: true });
  writeFileSync(join(klasor, "yeni", "olusturuldu.txt"), "yeni\n");
  writeFileSync(join(klasor, "kapsam-disi.md"), "izinsiz\n");
}

test("git kaydı: kullanıcının kaydedilmemiş değişikliklerine dokunmadan kaydeder ve tam geri alır", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), {
    "degistir.txt": "satır 1\n",
    "silinecek.txt": "silinecek\n",
    "staged.txt": "ilk\n",
    ".gitignore": "*.log\n",
  });
  // Kullanıcının işi: kaydedilmemiş, staged, izlenmeyen, yok sayılan ve gizli dosyalar.
  writeFileSync(join(proje, "degistir.txt"), "satır 1\nkullanıcı satırı\n");
  writeFileSync(join(proje, "staged.txt"), "staged değişiklik\n");
  o.git(proje, "add", "staged.txt");
  writeFileSync(join(proje, "izlenmeyen.txt"), "kullanıcının dosyası\n");
  writeFileSync(join(proje, "hata.log"), "yok sayılan\n");
  writeFileSync(join(proje, ".env"), "SAHTE=1\n");
  const durumOnce = o.git(proje, "status", "--porcelain");
  const h = hazirla(o, ["--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--izinli", "yeni/", "--kayit"]);

  const k = o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  assert.equal(k.kod, 0, k.stdout);
  assert.equal(k.json.mod, "git");
  assert.equal(k.json.geri_alma_kaydi, true);
  assert.equal(k.json.kaydedilmemis_degisiklik_vardi, true);
  assert.ok(k.json.yedeklenmeyen.some((y) => y.yol === ".env" && y.neden === "gizli_dosya"));
  assert.equal(o.git(proje, "status", "--porcelain"), durumOnce, "kayıt çalışma alanını değiştirmemeli");
  assert.equal(o.git(proje, "stash", "list"), "", "stash listesine bir şey eklenmemeli");
  assert.equal(o.calistir("anlik.mjs", ["kaydet", "--is", h.is]).json.zaten_vardi, true);

  codexGibiDegistir(proje);
  writeFileSync(join(proje, "izlenmeyen.txt"), "codex değiştirdi\n");

  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.equal(f.kod, 0, f.stdout);
  assert.deepEqual(Object.fromEntries(f.json.degisiklikler.map((d) => [d.yol, d.islem])), {
    "degistir.txt": "degisti",
    "izlenmeyen.txt": "degisti",
    "kapsam-disi.md": "eklendi",
    "silinecek.txt": "silindi",
    "yeni/olusturuldu.txt": "eklendi",
  });
  assert.deepEqual(f.json.kapsam_disi, ["kapsam-disi.md"]);
  assert.equal(f.json.head_degisti, false);
  assert.equal(f.json.index_degisti, false);
  const degistir = f.json.degisiklikler.find((d) => d.yol === "degistir.txt");
  assert.deepEqual([degistir.eklenen, degistir.silinen], [1, 0], "yalnızca Codex'in satırı sayılmalı");
  const yama = oku(f.json.yama);
  assert.match(yama, /\+codex satırı/);
  assert.doesNotMatch(yama, /SAHTE=1/);
  // Yeni dosyaların ve yedekten gelen dosyaların başlıkları da köke göre olmalı; yama geriye uygulanabilmeli.
  assert.deepEqual(yama.split("\n").filter((s) => s.startsWith("diff --git ")).sort(), [
    "diff --git a/degistir.txt b/degistir.txt",
    "diff --git a/izlenmeyen.txt b/izlenmeyen.txt",
    "diff --git a/kapsam-disi.md b/kapsam-disi.md",
    "diff --git a/silinecek.txt b/silinecek.txt",
    "diff --git a/yeni/olusturuldu.txt b/yeni/olusturuldu.txt",
  ]);
  assert.ok(!yama.includes(proje), "yamada yerel mutlak yol olmamalı");
  o.git(proje, "apply", "--check", "-R", f.json.yama);

  const plan = o.calistir("anlik.mjs", ["geri-al", "--is", h.is]);
  assert.equal(plan.json.onay_gerekli, true);
  assert.ok(existsSync(join(proje, "kapsam-disi.md")), "onaysız geri alma bir şey değiştirmemeli");

  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.kod, 0, g.stdout);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.equal(oku(join(proje, "degistir.txt")), "satır 1\nkullanıcı satırı\n");
  assert.equal(oku(join(proje, "izlenmeyen.txt")), "kullanıcının dosyası\n");
  assert.equal(oku(join(proje, "silinecek.txt")), "silinecek\n");
  assert.ok(!existsSync(join(proje, "yeni")), "Codex'in açtığı boş klasör kaldırılmalı");
  assert.ok(!existsSync(join(proje, "kapsam-disi.md")));
  assert.equal(statSync(join(proje, ".env")).size, 8, "gizli dosyaya dokunulmamalı");
  assert.equal(o.git(proje, "status", "--porcelain"), durumOnce);
  assert.equal(o.git(proje, "diff", "--cached", "--name-only"), "staged.txt\n");
});

test("git modu: çalışma klasörü alt klasörse dışarıdaki değişiklik yalnızca bildirilir", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "mono"), { "app/a.txt": "a\n", "lib/b.txt": "b\n" });
  const h = hazirla(o, ["--yer", "proje", "--cd", join(proje, "app"), "--izinli", "*.txt", "--kayit"]);
  assert.equal(o.calistir("anlik.mjs", ["kaydet", "--is", h.is]).kod, 0);
  writeFileSync(join(proje, "app", "a.txt"), "a2\n");
  writeFileSync(join(proje, "lib", "b.txt"), "b2\n");
  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.deepEqual(f.json.degisiklikler.map((d) => d.yol), ["a.txt"]);
  assert.deepEqual(f.json.calisma_klasoru_disi, ["lib/b.txt"]);
  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.equal(oku(join(proje, "app", "a.txt")), "a\n");
  assert.equal(oku(join(proje, "lib", "b.txt")), "b2\n", "çalışma klasörü dışına dokunulmamalı");
});

test("yalnızca seçilen yollar geri alınır", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), { "degistir.txt": "1\n", "silinecek.txt": "s\n" });
  const h = hazirla(o, ["--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--izinli", "yeni/", "--kayit"]);
  o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  codexGibiDegistir(proje);
  const plan = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--yol", "kapsam-disi.md"]);
  assert.deepEqual(plan.json.plan.silinecek, ["kapsam-disi.md"]);
  assert.deepEqual(plan.json.plan.geri_yuklenecek, []);
  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--yol", "kapsam-disi.md", "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.ok(!existsSync(join(proje, "kapsam-disi.md")));
  assert.match(oku(join(proje, "degistir.txt")), /codex satırı/, "seçilmeyen değişiklik kalmalı");
  assert.ok(existsSync(join(proje, "yeni", "olusturuldu.txt")));
  assert.equal(o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--yol", "yok.txt"]).kod, 2);
});

test("veri klasörü yalnızca kullanıcıya açık", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), { "a.txt": "a\n" });
  hazirla(o, ["--yer", "proje", "--cd", proje, "--izinli", "*.txt"]);
  assert.equal(statSync(o.veri).mode & 0o777, 0o700);
});

test("kopya kaydı: git olmayan klasörde kaydeder ve geri alır", () => {
  const o = ortamHazirla();
  const klasor = join(o.kok, "duz");
  dosyalariYaz(klasor, {
    "degistir.txt": "1\n",
    "silinecek.txt": "s\n",
    "node_modules/paket/index.js": "x\n",
    ".env": "SAHTE=1\n",
  });
  const h = hazirla(o, ["--yer", "proje", "--cd", klasor, "--izinli", "*.txt", "--kayit"]);
  assert.equal(h.ozet.geri_alma.tur, "kopya");
  assert.equal(h.ozet.geri_alma.dosya, 3, "node_modules sayılmaz");
  assert.ok(h.uyarilar.some((u) => /klasörün kopyası alınacak: 3 dosya, 1 MB'tan az/.test(u)));
  const k = o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  assert.equal(k.json.mod, "kopya");
  assert.deepEqual(k.json.atlanan_klasorler, ["node_modules"]);
  assert.ok(k.json.yedeklenmeyen.some((y) => y.yol === ".env" && y.neden === "gizli_dosya"));
  codexGibiDegistir(klasor);
  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.deepEqual(f.json.degisiklikler.map((d) => `${d.islem}:${d.yol}`).sort(), [
    "degisti:degistir.txt", "eklendi:kapsam-disi.md", "eklendi:yeni/olusturuldu.txt", "silindi:silinecek.txt",
  ]);
  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.equal(oku(join(klasor, "degistir.txt")), "1\n");
  assert.equal(oku(join(klasor, "silinecek.txt")), "s\n");
  assert.ok(!existsSync(join(klasor, "yeni")));
  assert.ok(!existsSync(join(klasor, "kapsam-disi.md")));
});

test("henüz commit'i olmayan depo: kayıtla kopya, kayıtsız dosya listesi", () => {
  const o = ortamHazirla();
  const klasor = join(o.kok, "bos-depo");
  dosyalariYaz(klasor, { "a.txt": "a\n" });
  o.git(klasor, "init", "-q");
  const h = hazirla(o, ["--yer", "proje", "--cd", klasor, "--izinli", "*.txt", "--kayit"]);
  assert.equal(h.ozet.geri_alma.tur, "kopya");
  const k = o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  assert.equal(k.json.mod, "kopya");
  assert.match(k.json.not, /commit yok/);
  const h2 = hazirla(o, ["--yer", "proje", "--cd", klasor, "--izinli", "*.txt"]);
  assert.equal(h2.ozet.geri_alma.tur, "liste");
  const k2 = o.calistir("anlik.mjs", ["kaydet", "--is", h2.is]);
  assert.equal(k2.json.mod, "liste");
  assert.match(k2.json.not, /commit yok/);
});

test("kayıtsız git: dosya kopyalamaz, .git'e yazmaz; temiz ve yeni dosyaları geri alır", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), { "degistir.txt": "satır 1\n", "silinecek.txt": "silinecek\n" });
  writeFileSync(join(proje, "izlenmeyen.txt"), "kullanıcının dosyası\n");
  const h = hazirla(o, ["--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--izinli", "yeni/"]);
  assert.equal(h.ozet.geri_alma_kaydi, false);
  assert.deepEqual(h.ozet.geri_alma, { tur: "git_liste", kaydedilmemis: 1, ornekler: ["izlenmeyen.txt"] });
  assert.ok(h.uyarilar.some((u) => /Kapsamda kaydedilmemiş ya da izlenmeyen 1 dosya var \(izlenmeyen\.txt\)/.test(u)));
  const nesneler = o.git(proje, "count-objects");

  const k = o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  assert.equal(k.kod, 0, k.stdout);
  assert.equal(k.json.mod, "git");
  assert.equal(k.json.geri_alma_kaydi, false);
  assert.equal(k.json.kaydedilmemis_degisiklik_vardi, false);
  assert.equal(o.git(proje, "count-objects"), nesneler, ".git'e nesne yazılmamalı");
  assert.deepEqual(readdirSync(join(o.veri, "isler", h.is, "anlik")), ["anlik.json"], "dosya kopyalanmamalı");

  codexGibiDegistir(proje);
  writeFileSync(join(proje, "izlenmeyen.txt"), "codex değiştirdi\n");
  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.equal(f.kod, 0, f.stdout);
  assert.equal(f.json.geri_alma_kaydi, false);
  assert.deepEqual(Object.fromEntries(f.json.degisiklikler.map((d) => [d.yol, d.islem])), {
    "degistir.txt": "degisti",
    "izlenmeyen.txt": "degisti",
    "kapsam-disi.md": "eklendi",
    "silinecek.txt": "silindi",
    "yeni/olusturuldu.txt": "eklendi",
  });
  const degistir = f.json.degisiklikler.find((d) => d.yol === "degistir.txt");
  assert.deepEqual([degistir.eklenen, degistir.silinen], [1, 0]);
  assert.equal(f.json.degisiklikler.find((d) => d.yol === "izlenmeyen.txt").geri_alinamaz, "kayit_yok");
  assert.equal(f.json.geri_alinamaz_sayisi, 1);
  assert.match(oku(f.json.yama), /\+codex satırı/);
  assert.deepEqual(oku(f.json.yama).split("\n").filter((s) => s.startsWith("diff --git ")).sort(), [
    "diff --git a/degistir.txt b/degistir.txt",
    "diff --git a/kapsam-disi.md b/kapsam-disi.md",
    "diff --git a/silinecek.txt b/silinecek.txt",
    "diff --git a/yeni/olusturuldu.txt b/yeni/olusturuldu.txt",
  ], "kayıtsız yamada yeni dosyaların başlıkları da köke göre olmalı");

  const plan = o.calistir("anlik.mjs", ["geri-al", "--is", h.is]);
  assert.equal(plan.json.geri_alma_kaydi, false);
  assert.deepEqual(plan.json.plan.geri_yuklenecek.sort(), ["degistir.txt", "silinecek.txt"]);
  assert.deepEqual(plan.json.plan.silinecek.sort(), ["kapsam-disi.md", "yeni/olusturuldu.txt"]);
  assert.deepEqual(plan.json.plan.geri_alinamayan, [{ yol: "izlenmeyen.txt", neden: "kayit_yok" }]);
  assert.match(plan.json.not, /Geri alma kaydı alınmadı/);

  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.equal(oku(join(proje, "degistir.txt")), "satır 1\n");
  assert.equal(oku(join(proje, "silinecek.txt")), "silinecek\n");
  assert.ok(!existsSync(join(proje, "yeni")));
  assert.ok(!existsSync(join(proje, "kapsam-disi.md")));
  assert.equal(oku(join(proje, "izlenmeyen.txt")), "codex değiştirdi\n", "kayıt yokken geri alınamaz");
});

test("kayıtsız git: kullanıcının kaydedilmemiş işi Codex'inkiyle karışmaz, silinmez", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), { "a.txt": "a\n", "b.txt": "b\n", "d.txt": "d\n", "c.txt": "c\n" });
  writeFileSync(join(proje, "a.txt"), "a\nkullanıcı\n");
  writeFileSync(join(proje, "b.txt"), "b\nkullanıcı\n");
  rmSync(join(proje, "d.txt"));
  writeFileSync(join(proje, "n.txt"), "staged yeni dosya\n");
  o.git(proje, "add", "n.txt");
  const h = hazirla(o, ["--yer", "proje", "--cd", proje, "--izinli", "*.txt"]);
  assert.equal(h.ozet.geri_alma.kaydedilmemis, 4);
  const k = o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  assert.equal(k.json.kaydedilmemis_dosya, 4);

  // Codex: a.txt'yi değiştirir, silinmiş d.txt'yi yeniden yazar, n.txt'yi staged alanından çıkarır, c.txt'yi değiştirir.
  writeFileSync(join(proje, "a.txt"), "a\nkullanıcı\ncodex\n");
  writeFileSync(join(proje, "d.txt"), "codex yazdı\n");
  o.git(proje, "rm", "-q", "--cached", "n.txt");
  writeFileSync(join(proje, "c.txt"), "c\ncodex\n");

  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.equal(f.kod, 0, f.stdout);
  const harita = Object.fromEntries(f.json.degisiklikler.map((d) => [d.yol, d]));
  assert.deepEqual(Object.keys(harita).sort(), ["a.txt", "c.txt", "d.txt"], "b.txt (dokunulmadı) ve n.txt (yalnızca index) listelenmez");
  assert.equal(harita["a.txt"].onceden_degismisti, true);
  assert.equal(harita["a.txt"].geri_alinamaz, "kayit_yok");
  assert.equal(harita["a.txt"].eklenen, null, "Codex'in payı ayrıştırılamaz");
  assert.equal(harita["d.txt"].islem, "eklendi");
  assert.equal(harita["d.txt"].geri_alinamaz, undefined);
  assert.deepEqual([harita["c.txt"].eklenen, harita["c.txt"].silinen], [1, 0]);
  assert.equal(f.json.index_degisti, true);
  assert.doesNotMatch(oku(f.json.yama), /kullanıcı/, "yamada kullanıcının değişikliği olmamalı");

  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.ok(g.json.uyarilar.some((u) => /Staged alanı değişmiş/.test(u)));
  assert.equal(oku(join(proje, "c.txt")), "c\n");
  assert.ok(!existsSync(join(proje, "d.txt")), "kullanıcının silmiş olduğu dosya yeniden silinmeli");
  assert.equal(oku(join(proje, "b.txt")), "b\nkullanıcı\n");
  assert.equal(oku(join(proje, "a.txt")), "a\nkullanıcı\ncodex\n", "önceden değişmiş dosya geri alınamaz, olduğu gibi kalır");
  assert.equal(oku(join(proje, "n.txt")), "staged yeni dosya\n", "staged alanından çıkan dosya silinmemeli");
});

test("kayıtsız, git dışı: yalnızca dosya listesi; geri almada yalnızca yeni dosyalar silinir", () => {
  const o = ortamHazirla();
  const klasor = join(o.kok, "duz");
  dosyalariYaz(klasor, { "degistir.txt": "1\n", "silinecek.txt": "s\n", "node_modules/paket/index.js": "x\n" });
  const h = hazirla(o, ["--yer", "proje", "--cd", klasor, "--izinli", "*.txt"]);
  assert.equal(h.ozet.geri_alma.tur, "liste");
  assert.ok(h.uyarilar.some((u) => /git deposu değil .* geri alma kaydı alınmayacak/.test(u)));
  const k = o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  assert.equal(k.json.mod, "liste");
  assert.equal(k.json.geri_alma_kaydi, false);
  assert.deepEqual(k.json.atlanan_klasorler, ["node_modules"]);
  assert.deepEqual(readdirSync(join(o.veri, "isler", h.is, "anlik")), ["anlik.json"], "dosya kopyalanmamalı");
  codexGibiDegistir(klasor);
  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.deepEqual(f.json.degisiklikler.map((d) => `${d.islem}:${d.yol}:${d.geri_alinamaz ?? "-"}`).sort(), [
    "degisti:degistir.txt:kayit_yok", "eklendi:kapsam-disi.md:-", "eklendi:yeni/olusturuldu.txt:-", "silindi:silinecek.txt:kayit_yok",
  ]);
  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.equal(g.json.silinen, 2);
  assert.deepEqual(g.json.geri_alinamayan.map((d) => d.yol).sort(), ["degistir.txt", "silinecek.txt"]);
  assert.ok(!existsSync(join(klasor, "yeni")));
  assert.ok(!existsSync(join(klasor, "kapsam-disi.md")));
  assert.match(oku(join(klasor, "degistir.txt")), /codex satırı/);
});

test("çıktı modu: yazılanları listeler, geri almada klasörü kaldırır", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), { "a.txt": "a\n" });
  const h = hazirla(o, ["--yer", "cikti", "--cd", proje]);
  assert.equal(o.calistir("anlik.mjs", ["kaydet", "--is", h.is]).json.mod, "cikti");
  dosyalariYaz(h.calisma_klasoru, { "rapor.md": "# Rapor\n", "ekler/tablo.csv": "a,b\n" });
  const f = o.calistir("anlik.mjs", ["fark", "--is", h.is]);
  assert.deepEqual(f.json.degisiklikler.map((d) => d.yol).sort(), ["ekler/tablo.csv", "rapor.md"]);
  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.ok(!existsSync(h.calisma_klasoru));
  assert.equal(oku(join(proje, "a.txt")), "a\n");
});

test("çalışan işte geri alma reddedilir", () => {
  const o = ortamHazirla();
  const proje = o.gitDeposu(join(o.kok, "proje"), { "a.txt": "a\n" });
  const h = hazirla(o, ["--yer", "proje", "--cd", proje, "--izinli", "*.txt"]);
  o.calistir("anlik.mjs", ["kaydet", "--is", h.is]);
  const metaYolu = join(o.veri, "isler", h.is, "is.json");
  const meta = JSON.parse(readFileSync(metaYolu, "utf8"));
  writeFileSync(metaYolu, JSON.stringify({ ...meta, calisan_pid: process.pid }));
  const g = o.calistir("anlik.mjs", ["geri-al", "--is", h.is, "--onay"]);
  assert.equal(g.kod, 2);
  assert.match(g.json.hata, /hâlâ çalışıyor/);
});
