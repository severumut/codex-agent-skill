// relay.mjs ve durum.mjs akışları, sahte Codex ile. Gerçek Codex'e ve ağa gidilmez.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { bekle, dosyalariYaz, ortamHazirla, oku } from "./yardimci.mjs";

const DANIS = ["--fiil", "danis", "--model", "gpt-9-astra", "--duzey", "high", "--baslik", "Plan incelemesi"];
const SAHTE_TOKEN = `gh${"p_"}${"Z".repeat(36)}`;

const cift = (argv, a, b) => argv.some((x, i) => x === a && argv[i + 1] === b);

function projeKur(o, ad = "proje") {
  const proje = o.gitDeposu(join(o.kok, ad), { "degistir.txt": "1\n", "silinecek.txt": "s\n", "src/a.ts": "export {};\n" });
  writeFileSync(join(proje, "izlenmeyen.txt"), "u\n");
  return proje;
}

test("hazirla kullanım hatalarını yakalar", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const dene = (args) => o.calistir("relay.mjs", ["hazirla", ...args]);
  const model = ["--model", "gpt-9-sol", "--duzey", "medium"];
  const beklenenler = [
    [["--fiil", "yaptir", ...model, "--cd", proje], /--yer gerekli/],
    [["--fiil", "yaptir", "--yer", "proje", ...model, "--cd", proje], /--izinli/],
    [["--fiil", "arastir", "--yer", "proje", ...model, "--cd", proje], /proje klasörüne yazmaz/],
    [["--fiil", "danis", "--internet", ...model, "--cd", proje], /internete çıkamaz/],
    [["--fiil", "yaptir", "--yer", "proje", "--izinli", "x", ...model, "--cd", o.ev], /çok geniş/],
    [["--fiil", "yaptir", "--yer", "proje", "--izinli", "../x", ...model, "--cd", proje], /mutlak yol ve \.\./],
    [["--fiil", "yapdir", ...model], /--fiil/],
    [["--fiil", "danis", "--model", "gpt 9", "--duzey", "high"], /--model/],
    [["--fiil", "danis", ...model, "--sure-dk", "500"], /--sure-dk/],
    [["--fiil", "danis", ...model, "--bilinmeyen", "x"], /bilinmeyen seçenek/],
  ];
  for (const [args, hata] of beklenenler) {
    const r = dene(args);
    assert.equal(r.kod, 2, `${args.join(" ")} → ${r.stdout}`);
    assert.match(r.json.hata, hata);
  }
  const turkce = dene(["--fiil", "danış", ...model, "--cd", proje]);
  assert.equal(turkce.kod, 0, turkce.stdout);
  assert.equal(turkce.json.ozet.fiil, "danis");
  assert.equal(turkce.json.ozet.yer, "yazma_yok");
});

test("danış işi: kart, gönderilen metin, argümanlar, ortam ve geçmiş", () => {
  const o = ortamHazirla({ kota_artisi: 3 });
  const proje = projeKur(o);
  const { is, tara } = o.isHazirla([...DANIS, "--cd", proje], "# Görev\n\nBENZERSIZ_ISARET planını incele.\n");
  assert.equal(tara.engel, false);
  assert.equal(tara.onay_gereken_bulgu, false);
  const kart = tara.kart.join("\n");
  assert.match(kart, /Codex'e gidecek iş: Plan incelemesi/);
  assert.match(kart, /Fiil: danış · Model: gpt-9-astra · high · Yer: yazma yok/);
  assert.match(kart, /İnternet: kapalı · Web araması: kapalı/);
  assert.match(kart, /Kota: 5 saatlik %12 · haftalık %30/);
  const gonderilecek = oku(tara.gonderilecek_yolu);
  assert.match(gonderilecek, /BENZERSIZ_ISARET/);
  assert.match(gonderilecek, /## Sabit kurallar \(codex-agent\)/);
  assert.match(gonderilecek, /Yalnızca okuyabilirsin/);
  assert.match(gonderilecek, /## Rapor/);

  const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(c.kod, 0, c.stdout);
  assert.equal(c.json.durum, "tamamlandi");
  assert.equal(c.json.rapor.durum, "tamamlandi");
  assert.equal(c.json.thread_id, "thr_sahte_1");
  assert.equal(c.json.etiket, "Codex söyledi · doğrulanmadı");
  assert.equal(c.json.kota.metin, "5 saatlik %12 · haftalık %30 → 5 saatlik %15 · haftalık %31");
  assert.deepEqual(c.json.kullanim, { girdi: 1200, onbellekten: 200, cikti: 340, akil_yurutme: 120 });
  assert.equal(c.json.calistirilan_komutlar.length, 1);

  const exec = o.execKayitlari().at(-1);
  assert.deepEqual(exec.argv.slice(0, 2), ["exec", "--ignore-user-config"]);
  assert.ok(cift(exec.argv, "-s", "read-only"));
  assert.ok(cift(exec.argv, "-m", "gpt-9-astra"));
  assert.ok(cift(exec.argv, "-c", "model_reasoning_effort=high"));
  assert.ok(cift(exec.argv, "-c", "web_search=disabled"));
  assert.ok(cift(exec.argv, "-c", "allow_login_shell=false"), "Codex'in komutları giriş kabuğuyla çalışmamalı");
  assert.ok(exec.argv.includes("--json") && exec.argv.includes("--output-schema"));
  assert.ok(!exec.argv.some((a) => a.startsWith("sandbox_workspace_write")));
  assert.ok(!exec.argv.includes("--skip-git-repo-check"));
  assert.equal(exec.argv.at(-1), "-");
  assert.equal(exec.girdi, gonderilecek);
  assert.equal(realpathSync(exec.cwd), proje);
  assert.ok(!exec.ortam.includes("SIZMAMALI_DEGISKEN"), "temizlenmemiş ortam değişkeni Codex'e geçti");
  assert.ok(exec.ortam.includes("CODEX_HOME"));

  for (const cikti of [c.stdout, oku(join(o.veri, "isler", is, "tur-1", "sonuc.json"))]) {
    assert.doesNotMatch(cikti, /acct_sahte|sahte\.kisi@/, "hesap bilgisi sızmamalı");
  }
  const gecmis = oku(join(o.veri, "gecmis.jsonl"));
  assert.match(gecmis, /"olay":"tur"/);
  assert.doesNotMatch(gecmis, /BENZERSIZ_ISARET/, "geçmişe görev metni yazılmamalı");
});

test("düzeltme turları resume ile gider ve sınırda durur", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const { is } = o.isHazirla([...DANIS, "--cd", proje]);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", is]).kod, 0);
  const kayitli = o.calistir("relay.mjs", ["hazirla", "--is", is, "--duzeltme", "--kayit"]);
  assert.equal(kayitli.kod, 2);
  assert.match(kayitli.json.hata, /ilk turunda/);
  for (const tur of [2, 3]) {
    const d = o.calistir("relay.mjs", ["hazirla", "--is", is, "--duzeltme"]);
    assert.equal(d.kod, 0, d.stdout);
    assert.equal(d.json.tur_no, tur);
    writeFileSync(d.json.gorev_yolu, "İkinci bulguyu ayrıntılandır.\n");
    const t = o.calistir("relay.mjs", ["tara", "--is", is]);
    assert.match(t.json.kart[0], new RegExp(`düzeltme turu ${tur - 1}`));
    const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
    assert.equal(c.kod, 0, c.stdout);
    const exec = o.execKayitlari().at(-1);
    const r = exec.argv.indexOf("resume");
    assert.deepEqual(exec.argv.slice(0, r + 2), ["exec", "-s", "read-only", "resume", "thr_sahte_1"]);
    const cler = exec.argv.flatMap((x, i) => (x === "-c" ? [i] : []));
    assert.ok(cler.length >= 2 && cler.every((i) => i > r), "her -c resume'dan sonra gelmeli");
    assert.ok(cift(exec.argv.slice(r), "-c", "allow_login_shell=false"), "düzeltme turunda da giriş kabuğu kapalı");
    assert.ok(!exec.argv.slice(r).includes("-s"));
    assert.ok(exec.argv.slice(r).includes("--ignore-user-config"));
    assert.match(exec.girdi, new RegExp(`^# Düzeltme turu ${tur - 1}`));
  }
  const fazla = o.calistir("relay.mjs", ["hazirla", "--is", is, "--duzeltme"]);
  assert.equal(fazla.kod, 2);
  assert.match(fazla.json.hata, /en fazla 2 düzeltme/);
});

test("relay'i yarıda ölen iş durdur ile kapanır, kilit bırakılır", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const a = o.isHazirla(["--fiil", "yaptir", "--model", "gpt-9-sol", "--duzey", "medium", "--baslik", "Yarım",
    "--yer", "proje", "--cd", proje, "--izinli", "*.txt"]);
  const yol = join(o.veri, "isler", a.is, "is.json");
  const meta = JSON.parse(oku(yol));
  const olu = spawnSync(process.execPath, ["-e", ""]).pid;
  meta.durum = "calisiyor";
  meta.calisan_pid = olu;
  meta.turlar.at(-1).durum = "calisiyor";
  writeFileSync(yol, JSON.stringify(meta));
  mkdirSync(join(o.veri, "kilitler"), { recursive: true });
  const kilitYolu = join(o.veri, "kilitler", `${createHash("sha256").update(meta.proje_koku).digest("hex").slice(0, 16)}.json`);
  writeFileSync(kilitYolu, JSON.stringify({ is: a.is, pid: olu, kok: meta.proje_koku, zaman: new Date().toISOString() }));
  assert.equal(o.calistir("durum.mjs", ["--isler"]).json.isler[0].durum, "yarim_kaldi");
  const d = o.calistir("relay.mjs", ["durdur", "--is", a.is]).json;
  assert.equal(d.kayit_kapatildi, true);
  assert.equal(o.calistir("durum.mjs", ["--isler"]).json.isler[0].durum, "durduruldu");
  assert.ok(!existsSync(kilitYolu));
  assert.equal(o.calistir("relay.mjs", ["durdur", "--is", a.is]).json.durduruluyor, false);
});

test("düzeyler: low–xhigh standart, max ve ultra yalnızca istenirse", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const uyarilar = (duzey) => o.calistir("relay.mjs", ["hazirla", "--fiil", "danis", "--model", "gpt-9-astra", "--duzey", duzey, "--cd", proje]).json.uyarilar;
  for (const duzey of ["low", "medium", "high", "xhigh"]) {
    assert.ok(!uyarilar(duzey).some((u) => /yalnızca kullanıcı isterse/.test(u)), duzey);
  }
  assert.ok(uyarilar("max").some((u) => /max standart düzeylerin .* dışında/.test(u)));
});

test("tam erişim: ayrı onay, sandbox'sız argümanlar, kart ve görev metni", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const yanlis = o.calistir("relay.mjs", ["hazirla", ...DANIS, "--cd", proje, "--tam-erisim"]);
  assert.equal(yanlis.kod, 2);
  assert.match(yanlis.json.hata, /yalnızca yazan işlerde/);

  const h = o.calistir("relay.mjs", ["hazirla", "--fiil", "yaptir", "--model", "gpt-9-sol", "--duzey", "high", "--baslik", "Derleme",
    "--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--tam-erisim"]);
  assert.equal(h.kod, 0, h.stdout);
  assert.equal(h.json.ozet.tam_erisim, true);
  assert.equal(h.json.ozet.internet, true);
  assert.ok(h.json.uyarilar.some((u) => /^Tam erişim: sandbox yok/.test(u)));
  writeFileSync(h.json.gorev_yolu, "# Görev\n\nDerlemeyi çalıştır.\n");
  const t = o.calistir("relay.mjs", ["tara", "--is", h.json.is]).json;
  assert.ok(t.kart.some((s) => /^Tam erişim: AÇIK/.test(s)), t.kart.join("\n"));
  assert.ok(t.kart.some((s) => /^İnternet: açık \(tam erişim\)/.test(s)));
  const metin = oku(t.gonderilecek_yolu);
  assert.match(metin, /Tam erişimle çalışıyorsun/);
  assert.match(metin, /sudo kullanma/);
  assert.match(metin, /Commit, push/);

  const onaysiz = o.calistir("relay.mjs", ["calistir", "--is", h.json.is]);
  assert.equal(onaysiz.kod, 3);
  assert.equal(onaysiz.json.neden, "tam_erisim_onayi_gerekli");
  assert.equal(o.execKayitlari().length, 0, "onaysız tam erişim Codex'e gitmemeli");

  const r = o.calistir("relay.mjs", ["calistir", "--is", h.json.is, "--tam-erisim-onayli"]);
  assert.equal(r.kod, 0, r.stdout);
  assert.equal(r.json.tam_erisim, true);
  assert.ok(r.json.uyarilar.some((u) => /dışındaki değişiklikler izlenmedi/.test(u)));
  let exec = o.execKayitlari().at(-1);
  assert.ok(cift(exec.argv, "-s", "danger-full-access"), exec.argv.join(" "));
  assert.ok(!exec.argv.some((x) => x.startsWith("sandbox_workspace_write")));
  assert.ok(exec.argv.includes("--ignore-user-config"));
  assert.ok(cift(exec.argv, "-c", "allow_login_shell=false"), "tam erişimde de giriş kabuğu kapalı");

  const d = o.calistir("relay.mjs", ["hazirla", "--is", h.json.is, "--duzeltme"]).json;
  writeFileSync(d.gorev_yolu, "Uyarıları da düzelt.\n");
  o.calistir("relay.mjs", ["tara", "--is", h.json.is]);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", h.json.is]).json.neden, "tam_erisim_onayi_gerekli");
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", h.json.is, "--tam-erisim-onayli"]).kod, 0);
  exec = o.execKayitlari().at(-1);
  assert.deepEqual(exec.argv.slice(0, 4), ["exec", "-s", "danger-full-access", "resume"]);
  const gecmis = oku(join(o.veri, "gecmis.jsonl"));
  assert.match(gecmis, /"tam_erisim":true/);
});

test("tam erişim düzeltme turunda açılabilir; vazgeçilirse eski hale döner", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const okuma = o.isHazirla([...DANIS, "--cd", proje]);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", okuma.is]).kod, 0);
  const ret = o.calistir("relay.mjs", ["hazirla", "--is", okuma.is, "--duzeltme", "--tam-erisim"]);
  assert.equal(ret.kod, 2);
  assert.match(ret.json.hata, /yalnızca yazan işlerde/);

  const { is } = o.isHazirla(["--fiil", "yaptir", "--model", "gpt-9-sol", "--duzey", "medium", "--yer", "proje", "--cd", proje, "--izinli", "*.txt"]);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", is]).kod, 0);
  assert.ok(cift(o.execKayitlari().at(-1).argv, "-s", "workspace-write"));

  const vazgecilecek = o.calistir("relay.mjs", ["hazirla", "--is", is, "--duzeltme", "--tam-erisim"]);
  assert.equal(vazgecilecek.kod, 0, vazgecilecek.stdout);
  assert.equal(vazgecilecek.json.ozet.tam_erisim, true);
  assert.equal(o.calistir("relay.mjs", ["vazgec", "--is", is]).kod, 0);
  const geri = o.calistir("relay.mjs", ["hazirla", "--is", is, "--duzeltme"]);
  assert.equal(geri.json.ozet.tam_erisim, false);
  assert.equal(geri.json.ozet.internet, false);
  assert.equal(o.calistir("relay.mjs", ["vazgec", "--is", is]).kod, 0);

  const d = o.calistir("relay.mjs", ["hazirla", "--is", is, "--duzeltme", "--tam-erisim"]);
  assert.ok(d.json.uyarilar.some((u) => /^Tam erişim: sandbox yok/.test(u)));
  writeFileSync(d.json.gorev_yolu, "Testleri derleme klasörüne yazarak çalıştır.\n");
  const t = o.calistir("relay.mjs", ["tara", "--is", is]).json;
  assert.ok(t.kart.some((s) => /^Tam erişim: AÇIK/.test(s)));
  const metin = oku(t.gonderilecek_yolu);
  assert.match(metin, /Bu turdan itibaren tam erişim/);
  assert.match(metin, /internet ve paket kurma yasağı artık geçerli değil/);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", is]).json.neden, "tam_erisim_onayi_gerekli");
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", is, "--tam-erisim-onayli"]).kod, 0);
  assert.deepEqual(o.execKayitlari().at(-1).argv.slice(0, 4), ["exec", "-s", "danger-full-access", "resume"]);
});

test("dikkat edilecek komutlar sonuçta listelenir", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  o.sahte({ senaryo: "riskli" });
  const { is } = o.isHazirla([...DANIS, "--cd", proje]);
  const r = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(r.kod, 0, r.stdout);
  const turler = r.json.riskli_komutlar.flatMap((k) => k.turler);
  for (const beklenen of ["git_yazma", "yayin", "uzak_erisim", "bulut_veritabani"]) assert.ok(turler.includes(beklenen), beklenen);
  assert.ok(!r.json.riskli_komutlar.some((k) => /swift test/.test(k.komut)));
  assert.ok(r.json.uyarilar.some((u) => /Dikkat edilecek komutlar çalıştı/.test(u)));
});

test("vazgeç: gönderilmemiş ilk tur kapanır, düzeltme turu silinir", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const a = o.isHazirla([...DANIS, "--cd", proje]);
  assert.equal(o.calistir("relay.mjs", ["vazgec", "--is", a.is]).json.vazgecildi, true);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", a.is]).kod, 2);
  assert.equal(o.calistir("durum.mjs", ["--isler"]).json.isler[0].durum, "vazgecildi");

  const b = o.isHazirla([...DANIS, "--cd", proje]);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", b.is]).kod, 0);
  const d = o.calistir("relay.mjs", ["hazirla", "--is", b.is, "--duzeltme"]).json;
  assert.equal(d.tur_no, 2);
  assert.equal(o.calistir("relay.mjs", ["vazgec", "--is", b.is]).kod, 0);
  assert.equal(o.calistir("relay.mjs", ["hazirla", "--is", b.is, "--duzeltme"]).json.tur_no, 2);
  assert.equal(o.calistir("relay.mjs", ["vazgec", "--is", b.is]).kod, 0);
  const meta = JSON.parse(oku(join(o.veri, "isler", b.is, "is.json")));
  assert.equal(meta.durum, "tamamlandi");
  assert.equal(meta.turlar.length, 1);
});

test("gönderim kapıları: tarama, sır, kişisel veri, değişen metin", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const h = o.calistir("relay.mjs", ["hazirla", ...DANIS, "--cd", proje]).json;
  const once = o.calistir("relay.mjs", ["calistir", "--is", h.is]);
  assert.equal(once.kod, 2);
  assert.match(once.json.hata, /önce `relay.mjs tara`/);

  writeFileSync(h.gorev_yolu, `# Görev\n\nAyar: ${SAHTE_TOKEN}\n`);
  const t = o.calistir("relay.mjs", ["tara", "--is", h.is]);
  assert.equal(t.json.engel, true);
  assert.ok(!t.stdout.includes(SAHTE_TOKEN), "tarama çıktısı sırrı göstermemeli");
  const sir = o.calistir("relay.mjs", ["calistir", "--is", h.is, "--uyarilar-onayli"]);
  assert.equal(sir.kod, 3);
  assert.equal(sir.json.neden, "sir_bulundu");

  writeFileSync(h.gorev_yolu, "# Görev\n\nMüşteri: ali.veli@sirket.com.tr\n");
  o.calistir("relay.mjs", ["tara", "--is", h.is]);
  const kisisel = o.calistir("relay.mjs", ["calistir", "--is", h.is]);
  assert.equal(kisisel.kod, 3);
  assert.equal(kisisel.json.neden, "onay_gerekli");
  assert.equal(o.execKayitlari().length, 0, "kapıdan dönen iş Codex'e gitmemeli");

  writeFileSync(h.gorev_yolu, "# Görev\n\nBaşka bir metin.\n");
  const degisti = o.calistir("relay.mjs", ["calistir", "--is", h.is, "--uyarilar-onayli"]);
  assert.equal(degisti.kod, 3);
  assert.equal(degisti.json.neden, "onizleme_degisti");

  o.calistir("relay.mjs", ["tara", "--is", h.is]);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", h.is]).kod, 0);
  assert.equal(o.execKayitlari().length, 1);
});

test("kota kapıları: eşik, dolu, okunamayan", () => {
  const o = ortamHazirla({ kota: "95,10" });
  const proje = projeKur(o);
  const a = o.isHazirla([...DANIS, "--cd", proje]);
  assert.match(a.tara.kart.join("\n"), /durma eşiğinde/);
  const esik = o.calistir("relay.mjs", ["calistir", "--is", a.is]);
  assert.equal(esik.kod, 3);
  assert.equal(esik.json.neden, "kota_esigi");
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", a.is, "--kota-onayli"]).kod, 0);

  o.sahte({ kota: "dolu" });
  const b = o.isHazirla([...DANIS, "--cd", proje]);
  const dolu = o.calistir("relay.mjs", ["calistir", "--is", b.is, "--kota-onayli"]);
  assert.equal(dolu.kod, 3);
  assert.equal(dolu.json.neden, "kota_dolu");
  assert.ok(dolu.json.kota.acilis_yerel, "açılış zamanı gösterilmeli");

  o.sahte({ kota: "okunamaz" });
  const c = o.isHazirla([...DANIS, "--cd", proje]);
  assert.equal(c.tara.kota.metin, "okunamadı");
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", c.is]).json.neden, "kota_okunamadi");
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", c.is, "--kota-onayli"]).kod, 0);
});

test("araştır: varsayılan web araması açık, proje verilmezse boş klasörde çalışır", () => {
  const o = ortamHazirla({ senaryo: "web" });
  const { is, tara } = o.isHazirla(["--fiil", "arastir", "--model", "gpt-9-sol", "--duzey", "high"]);
  assert.match(tara.kart.join("\n"), /Yerel dosya okumaz/);
  assert.match(oku(tara.gonderilecek_yolu), /boş bir geçici klasör/);
  const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(c.kod, 0, c.stdout);
  // Çok sorgulu aramada sorguların hepsi listelenir ve sırlar örtülür; boş öğe atlanır; action'sız eski biçim de okunur.
  assert.deepEqual(c.json.web_aramalari, ["birinci sorgu", "ikinci sorgu", "anahtar [gizlendi]", "https://example.com/belge", "eski biçim sorgu"]);
  const exec = o.execKayitlari().at(-1);
  assert.ok(cift(exec.argv, "-c", "web_search=live"));
  assert.ok(exec.argv.includes("--skip-git-repo-check"));
  assert.ok(realpathSync(exec.cwd).startsWith(realpathSync(join(o.veri, "isler", is))));
});

test("web araması her fiilde açılabilir; sorgu kuralı görev metnine eklenir", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const { is, tara } = o.isHazirla([...DANIS, "--cd", proje, "--web", "live"]);
  assert.match(tara.kart.join("\n"), /İnternet: kapalı · Web araması: açık/);
  assert.match(oku(tara.gonderilecek_yolu), /Arama sorgularına kod parçası, şirket içi sistem, proje, müşteri ya da kişi adı yazma/);
  assert.equal(o.calistir("relay.mjs", ["calistir", "--is", is]).kod, 0);
  assert.ok(cift(o.execKayitlari().at(-1).argv, "-c", "web_search=live"));
  const y = o.isHazirla([
    "--fiil", "yaptir", "--yer", "proje", "--cd", proje, "--izinli", "src/", "--model", "gpt-9-sol", "--duzey", "medium", "--web", "live",
  ]);
  assert.match(y.tara.kart.join("\n"), /İnternet: kapalı · Web araması: açık/);
  const kapali = o.isHazirla([...DANIS, "--cd", proje]);
  assert.match(oku(kapali.tara.gonderilecek_yolu), /- Web araması kullanma\./);
});

test("proje klasöründe kayıtlı yazma: fark, kapsam dışı, kilit, tam geri alma ve karar", () => {
  const o = ortamHazirla({ senaryo: "dosya_yaz" });
  const proje = projeKur(o);
  const { is, tara } = o.isHazirla([
    "--fiil", "yaptir", "--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--izinli", "yeni/",
    "--model", "gpt-9-sol", "--duzey", "medium", "--internet", "--kayit",
  ]);
  assert.ok(tara.kart.includes("Geri alma: kayıt alınacak (git kaydı, dosya kopyalanmaz)"), tara.kart.join("\n"));
  const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(c.kod, 0, c.stdout);
  const exec = o.execKayitlari().at(-1);
  assert.ok(cift(exec.argv, "-s", "workspace-write"));
  assert.ok(cift(exec.argv, "-c", "sandbox_workspace_write.network_access=true"));
  assert.ok(!exec.argv.includes("--skip-git-repo-check"));
  assert.equal(c.json.fark.mod, "git");
  assert.equal(c.json.fark.geri_alma_kaydi, true);
  assert.equal(c.json.fark.geri_alinamaz_sayisi, 0);
  assert.equal(c.json.fark.dosya_sayisi, 5);
  assert.deepEqual(c.json.fark.kapsam_disi, ["kapsam-disi.md"]);
  assert.ok(c.json.uyarilar.some((u) => /İzinli kapsam dışında/.test(u)));
  assert.ok(existsSync(c.json.dosyalar.yama));
  assert.equal(readdirSync(join(o.veri, "kilitler")).length, 0, "kilit bırakılmalı");

  const g = o.calistir("anlik.mjs", ["geri-al", "--is", is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.equal(o.git(proje, "status", "--porcelain"), "?? izlenmeyen.txt\n");
  assert.equal(oku(join(proje, "izlenmeyen.txt")), "u\n");

  const k = o.calistir("relay.mjs", ["karar", "--is", is, "--karar", "geri_alindi", "--neden", "kapsam_disi"]);
  assert.equal(k.kod, 0, k.stdout);
  assert.match(oku(join(o.veri, "gecmis.jsonl")), /"olay":"karar","is":"[^"]+","karar":"geri_alindi"/);
  assert.equal(o.calistir("relay.mjs", ["karar", "--is", is, "--karar", "harika"]).kod, 2);
});

test("proje klasöründe kayıtsız yazma (varsayılan): kart, uyarılar, kısmi geri alma", () => {
  const o = ortamHazirla({ senaryo: "dosya_yaz" });
  const proje = projeKur(o);
  const nesneler = o.git(proje, "count-objects");
  const { is, hazirla, tara } = o.isHazirla([
    "--fiil", "yaptir", "--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--izinli", "yeni/",
    "--model", "gpt-9-sol", "--duzey", "medium",
  ]);
  assert.equal(hazirla.ozet.geri_alma_kaydi, false);
  assert.ok(hazirla.uyarilar.some((u) => /Kapsamda kaydedilmemiş ya da izlenmeyen 1 dosya var \(izlenmeyen\.txt\)/.test(u)));
  assert.ok(tara.kart.includes(
    "Geri alma: kayıt yok · yeni dosyalar silinir, iş öncesinde temiz olan dosyalar git ile geri döner · kapsamdaki 1 kaydedilmemiş dosya geri alınamaz",
  ), tara.kart.join("\n"));
  const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(c.kod, 0, c.stdout);
  assert.equal(c.json.anlik.geri_alma_kaydi, false);
  assert.equal(c.json.fark.geri_alma_kaydi, false);
  assert.equal(c.json.fark.uyari, undefined, "bitmiş işin farkı ara durum sayılmaz");
  assert.equal(c.json.fark.dosya_sayisi, 5);
  assert.equal(c.json.fark.geri_alinamaz_sayisi, 1);
  assert.ok(c.json.uyarilar.some((u) => /1 değişiklik geri alınamaz \(geri alma kaydı alınmadı\)/.test(u)));
  assert.equal(o.git(proje, "count-objects"), nesneler, "kayıtsız işte .git'e nesne yazılmamalı");
  assert.match(oku(join(o.veri, "gecmis.jsonl")), /"geri_alma_kaydi":false/);

  const g = o.calistir("anlik.mjs", ["geri-al", "--is", is, "--onay"]);
  assert.equal(g.json.dogrulama_tamam, true, g.stdout);
  assert.deepEqual(g.json.geri_alinamayan, [{ yol: "izlenmeyen.txt", neden: "kayit_yok" }]);
  assert.equal(o.git(proje, "status", "--porcelain"), "?? izlenmeyen.txt\n");
  assert.equal(oku(join(proje, "izlenmeyen.txt")), "codex değiştirdi\n");

  const t = o.isHazirla(["--fiil", "yaptir", "--yer", "cikti", "--cd", proje, "--model", "gpt-9-luna", "--duzey", "low", "--kayit"]);
  assert.ok(t.hazirla.uyarilar.some((u) => /--kayit yalnızca proje klasöründe/.test(u)));
  assert.ok(!t.tara.kart.some((satir) => satir.startsWith("Geri alma:")));
});

test("aynı projede ikinci yazma işi kilide takılır", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const { is } = o.isHazirla([
    "--fiil", "yaptir", "--yer", "proje", "--cd", proje, "--izinli", "*.txt", "--model", "gpt-9-sol", "--duzey", "medium",
  ]);
  mkdirSync(join(o.veri, "kilitler"), { recursive: true });
  const ad = createHash("sha256").update(proje).digest("hex").slice(0, 16);
  writeFileSync(join(o.veri, "kilitler", `${ad}.json`), JSON.stringify({
    is: "20990101-000000-abcd", pid: process.pid, kok: proje, zaman: new Date().toISOString(),
  }));
  const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(c.kod, 3);
  assert.equal(c.json.neden, "kilitli");
  assert.equal(c.json.kilit.is, "20990101-000000-abcd");
});

test("çıktı klasörü ve git olmayan proje", () => {
  const o = ortamHazirla({ senaryo: "cikti" });
  const proje = projeKur(o);
  const a = o.isHazirla(["--fiil", "yaptir", "--yer", "cikti", "--cd", proje, "--model", "gpt-9-luna", "--duzey", "low"]);
  assert.match(oku(a.tara.gonderilecek_yolu), /Okuyacağın proje: .*orada hiçbir dosyayı değiştirme/);
  const c = o.calistir("relay.mjs", ["calistir", "--is", a.is]);
  assert.equal(c.kod, 0, c.stdout);
  const exec = o.execKayitlari().at(-1);
  assert.equal(realpathSync(exec.cwd), realpathSync(a.hazirla.calisma_klasoru));
  assert.ok(exec.argv.includes("--skip-git-repo-check"));
  assert.deepEqual(c.json.fark.degisiklikler.map((d) => d.yol), ["rapor.md"]);
  assert.equal(c.json.dosyalar.cikti_klasoru, a.hazirla.calisma_klasoru);

  o.sahte({ senaryo: "dosya_yaz" });
  const duz = join(o.kok, "duz");
  dosyalariYaz(duz, { "degistir.txt": "1\n", "silinecek.txt": "s\n" });
  const b = o.isHazirla(["--fiil", "yaptir", "--yer", "proje", "--cd", duz, "--izinli", "*.txt", "--model", "gpt-9-sol", "--duzey", "medium"]);
  assert.ok(b.hazirla.uyarilar.some((u) => /git deposu değil/.test(u)));
  assert.ok(b.tara.kart.includes("Geri alma: kayıt yok · yalnızca Codex'in yeni oluşturduğu dosyalar silinebilir"));
  const d = o.calistir("relay.mjs", ["calistir", "--is", b.is]);
  assert.equal(d.kod, 0, d.stdout);
  assert.equal(d.json.fark.mod, "liste");
  assert.equal(d.json.fark.dosya_sayisi, 4);
  assert.equal(d.json.fark.geri_alinamaz_sayisi, 2);
  assert.ok(o.execKayitlari().at(-1).argv.includes("--skip-git-repo-check"));
});

test("zaman aşımı işi durdurur", () => {
  const o = ortamHazirla({ senaryo: "yavas", bekleme_ms: 20_000 });
  const proje = projeKur(o);
  const { is } = o.isHazirla([...DANIS, "--cd", proje, "--sure-dk", "0.02"]);
  const bas = Date.now();
  const c = o.calistir("relay.mjs", ["calistir", "--is", is]);
  assert.equal(c.kod, 124, c.stdout);
  assert.equal(c.json.durum, "zaman_asimi");
  assert.equal(c.json.hata.tur, "zaman_asimi");
  assert.ok(Date.now() - bas < 15_000);
});

test("hata türleri, rapor sorunları ve olay kaydındaki uyarılar", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const dene = (senaryo) => {
    o.sahte({ senaryo, kota: "12,30" });
    const { is } = o.isHazirla([...DANIS, "--cd", proje]);
    return o.calistir("relay.mjs", ["calistir", "--is", is]);
  };
  const hata = dene("hata");
  assert.equal(hata.kod, 1);
  assert.equal(hata.json.hata.tur, "codex_hatasi");
  assert.ok(hata.json.hata.stderr_son.some((s) => /stream disconnected/.test(s)));
  assert.equal(dene("model_yok").json.hata.tur, "model_hatasi");
  assert.equal(dene("kota_bitti").json.hata.tur, "kota_doldu");

  const sema = dene("sema_disi");
  assert.equal(sema.kod, 0);
  assert.equal(sema.json.rapor, null);
  assert.match(sema.json.rapor_hatasi, /JSON değil/);
  assert.equal(sema.json.son_mesaj_ozeti, "Tamamdır, işi bitirdim.");

  const sizinti = dene("sir_sizdir");
  assert.match(sizinti.json.rapor.ozet, /\[gizlendi\]/);
  assert.ok(!sizinti.stdout.includes(`${"gh"}${"p_"}${"B".repeat(36)}`));

  const gizli = dene("gizli");
  assert.deepEqual(gizli.json.gizli_dosya_erisimi, [".env"]);
  assert.ok(gizli.json.uyarilar.some((u) => /gizli dosya/.test(u)));

  const engel = dene("engel");
  assert.deepEqual(engel.json.engeller.map((e) => e.tur).sort(), ["ag_engeli", "yazma_engeli"]);
});

test("codex bulunamazsa gönderilmez", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const { is } = o.isHazirla([...DANIS, "--cd", proje]);
  const c = o.calistir("relay.mjs", ["calistir", "--is", is], { CODEX_AGENT_CODEX_BIN: join(o.kok, "yok", "codex") });
  assert.equal(c.kod, 127);
  assert.equal(c.json.neden, "codex_yok");
});

test("çalışan işi durdur; durum ilerlemeyi gösterir", async () => {
  const o = ortamHazirla({ senaryo: "yavas", bekleme_ms: 20_000 });
  const proje = projeKur(o);
  const { is } = o.isHazirla([...DANIS, "--cd", proje]);
  const { bitti } = o.arkaPlanda("relay.mjs", ["calistir", "--is", is]);
  let meta = null;
  for (let i = 0; i < 100; i += 1) {
    meta = JSON.parse(oku(join(o.veri, "isler", is, "is.json")));
    if (meta.codex_pid) break;
    await bekle(100);
  }
  assert.ok(meta.codex_pid, "Codex süreci başlamalı");
  await bekle(300);
  const d = o.calistir("durum.mjs", ["--is", is]);
  assert.equal(d.json.is.durum, "calisiyor");
  assert.ok(d.json.is.ilerleme.olay_sayisi >= 2);
  const dur = o.calistir("relay.mjs", ["durdur", "--is", is]);
  assert.equal(dur.json.durduruluyor, true);
  const sonuc = await bitti;
  assert.equal(sonuc.kod, 143, sonuc.stdout);
  assert.equal(sonuc.json.durum, "durduruldu");
});

test("durum.mjs: kontrol, kota, katalog, işler, geçmiş", () => {
  const o = ortamHazirla();
  const proje = projeKur(o);
  const kontrol = o.calistir("durum.mjs", ["--kontrol"]);
  assert.equal(kontrol.json.kontrol.tamam, true, kontrol.stdout);
  assert.equal(kontrol.json.kontrol.giris, "var");
  assert.equal(kontrol.json.kontrol.codex.surum, "0.167.2");
  assert.doesNotMatch(kontrol.stdout, /sahte\.kisi@/);

  o.sahte({ giris: "yok" });
  const girissiz = o.calistir("durum.mjs", ["--kontrol"]).json.kontrol;
  assert.equal(girissiz.giris, "yok");
  assert.ok(girissiz.sorunlar.some((s) => /codex login/.test(s)));
  o.sahte({ giris: "var" });

  const kota = o.calistir("durum.mjs", ["--kota"]);
  assert.equal(kota.json.kota.metin, "5 saatlik %12 · haftalık %30");
  assert.equal(kota.json.kota.sifirlama_hakki, 1);
  assert.doesNotMatch(kota.stdout, /acct_sahte|sahte\.kisi@/);

  const katalog = o.calistir("durum.mjs", ["--katalog", "--yenile"]).json.katalog;
  assert.equal(katalog.durum, "tamam");
  assert.equal(katalog.aileler.sol.guncel.id, "gpt-9-sol");
  assert.deepEqual(katalog.aileler.sol.digerleri, ["gpt-8.5-sol"]);
  assert.equal(katalog.aileler.astra.guncel.hizli_katman, "2x hız, daha fazla kullanım");
  assert.equal(katalog.baslangic_tablosu.find((s) => s.is === "danisma").model, "gpt-9-astra");
  assert.equal(katalog.baslangic_tablosu.find((s) => s.is === "zor_kod").zorsa.model, "gpt-9-astra");
  assert.deepEqual(katalog.emekliye_ayrilacaklar.map((m) => m.id), ["gpt-7-sol"]);

  const eski = o.calistir("relay.mjs", ["hazirla", "--fiil", "danis", "--model", "gpt-8.5-sol", "--duzey", "ultra", "--cd", proje]);
  assert.ok(eski.json.uyarilar.some((u) => /güncel model gpt-9-sol/.test(u)), eski.stdout);
  assert.ok(eski.json.uyarilar.some((u) => /ultra standart düzeylerin .* dışında: yalnızca kullanıcı isterse/.test(u)));
  assert.ok(eski.json.uyarilar.some((u) => /ultra, Codex'in otomatik iş dağıtan modu/.test(u)));
  const luna = o.calistir("relay.mjs", ["hazirla", "--fiil", "danis", "--model", "gpt-9-luna", "--duzey", "ultra", "--cd", proje]);
  assert.ok(luna.json.uyarilar.some((u) => /desteklemiyor/.test(u)), luna.stdout);

  const { is } = o.isHazirla([...DANIS, "--cd", proje]);
  o.calistir("relay.mjs", ["calistir", "--is", is]);
  o.calistir("relay.mjs", ["karar", "--is", is, "--karar", "kabul"]);
  const isler = o.calistir("durum.mjs", ["--isler"]).json.isler;
  assert.ok(isler.some((i) => i.is === is && i.durum === "tamamlandi" && i.karar === "kabul"));
  const gecmis = o.calistir("durum.mjs", ["--gecmis"]).json.gecmis;
  assert.equal(gecmis.model_ve_duzey["gpt-9-astra · high"].tur, 1);
  assert.equal(gecmis.kararlar.kabul, 1);
  assert.equal(gecmis.kalibrasyon.oneri_zamani, false);
  const ozet = o.calistir("durum.mjs", []).json;
  assert.equal(ozet.kurulum.tamam, true);
  assert.equal(ozet.kota.metin, "5 saatlik %12 · haftalık %30");
  assert.deepEqual(ozet.calisan_isler, []);
});
