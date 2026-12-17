// Görev metni taraması, sır gizleme, gizli dosya tanıma ve kapsam desenleri.
// Sahte sırlar çalışma anında birleştirilir; bu dosyada gerçek biçimli bir sır düz metin olarak durmaz.

import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

process.env.CODEX_AGENT_HOME = mkdtempSync(join(tmpdir(), "codex-agent-tarayici-"));
const { desenEslesir, gizliDosyaMi, kotaMetni, metniTara, olaydakiGizliDosyalar, riskliKomutTurleri, sirlariGizle } = await import(
  "../codex-agent/scripts/ortak.mjs"
);

const kurallar = (metin, secenek) => metniTara(metin, secenek).map((b) => `${b.tur}:${b.kural}`);

function tcknUret(dokuz) {
  const d = [...dokuz].map(Number);
  const onuncu = (((d[0] + d[2] + d[4] + d[6] + d[8]) * 7 - (d[1] + d[3] + d[5] + d[7])) % 10 + 10) % 10;
  const on = [...d, onuncu];
  return `${dokuz}${onuncu}${on.reduce((a, b) => a + b, 0) % 10}`;
}

const SAHTE = {
  ozel_anahtar: `-----BEGIN ${"OPENSSH"} PRIVATE KEY-----`,
  aws: `AKIA${"IOSFODNN7EXAMPLE"}`,
  github: `gh${"p_"}${"a".repeat(36)}`,
  slack: `xox${"b-"}1234567890-abcdefghij`,
  api: `sk-${"proj-"}${"A".repeat(30)}`,
  google: `AIza${"B".repeat(35)}`,
  jwt: `eyJ${"hbGciOiJIUzI1NiJ9"}.eyJ${"zdWIiOiIxMjM0NTY3ODkwIn0"}.${"c".repeat(20)}`,
};

test("sırlar bulunur ve yalnızca kural ile satır bildirilir", () => {
  const metin = [
    SAHTE.ozel_anahtar,
    `aws: ${SAHTE.aws}`,
    `token ${SAHTE.github}`,
    `slack ${SAHTE.slack}`,
    `anahtar ${SAHTE.api}`,
    `google ${SAHTE.google}`,
    `jwt ${SAHTE.jwt}`,
    `Authorization: Bearer ${"d".repeat(24)}`,
    `DefaultEndpointsProtocol=https;AccountName=x;AccountKey=${"E".repeat(40)}==`,
    `postgres://app:${"Gizli123"}@db.example.com:5432/app`,
    `Server=db;Database=app;User ID=sa;Password=${"Pa55word!"};`,
    `const parola = "${"Gizli123"}"`,
  ].join("\n");
  const bulgular = metniTara(metin);
  const sirlar = new Set(bulgular.filter((b) => b.tur === "sir").map((b) => b.kural));
  for (const kural of [
    "ozel_anahtar", "aws_erisim_anahtari", "github_token", "slack_token", "api_anahtari", "google_api_anahtari", "jwt",
    "bearer_token", "azure_hesap_anahtari", "parolali_baglanti", "baglanti_dizesi_parolasi", "parola_atamasi",
  ]) {
    assert.ok(sirlar.has(kural), `${kural} bulunmalı`);
  }
  for (const b of bulgular.filter((x) => x.tur === "sir")) assert.equal(b.ornek, undefined, "sır bulgusunda örnek olmaz");
});

test("parola sayılmaması gereken satırlar sır sayılmaz", () => {
  const metin = [
    "let password = textField.text",
    'PASSWORD: "changeme"',
    'api_key = "${API_KEY}"',
    "postgres://app:${DB_PASS}@db/app",
    "secret: abc",
    "Password=Pa55word! (bağlantı dizesi değil)",
  ].join("\n");
  const sirlar = metniTara(metin).filter((b) => b.tur === "sir").map((b) => `${b.satir}:${b.kural}`);
  // Son satır parola_atamasi kuralına uyar (rakam ve harf içeren 8+ karakter); bağlantı dizesi kuralına uymaz.
  assert.deepEqual(sirlar, ["6:parola_atamasi"]);
});

test("kişisel veri ve iç adresler maskeli örnekle bulunur", () => {
  const metin = [
    "ali.veli@sirket.com.tr adresine yaz",
    "noreply@sirket.com ve kisi@example.com sayılmaz",
    "tel 0532 123 45 67",
    `tckn ${tcknUret("123456789")} ve geçersiz 12345678901`,
    "iban TR33 0006 1005 1978 6457 8413 26",
    "araç 34 ABC 123, bellek 16 GB 512",
    "http://10.0.0.5:8080/api ve https://wiki.corp/sayfa",
    "api.sirket-ici.net/v1",
  ].join("\n");
  const sonuc = kurallar(metin, { icAlanlar: ["sirket-ici.net"] });
  assert.deepEqual(sonuc.sort(), [
    "ic_adres:ic_alan_adi", "ic_adres:ic_alan_adi", "ic_adres:ozel_ip",
    "kisisel:e_posta", "kisisel:iban", "kisisel:plaka", "kisisel:tckn", "kisisel:telefon",
  ].sort());
  const eposta = metniTara("ali.veli@sirket.com.tr").find((b) => b.kural === "e_posta");
  assert.ok(!eposta.ornek.includes("veli@sirket"), "örnek maskeli olmalı");
});

test("sırlar gizlenir, anahtar adı kalır", () => {
  assert.equal(sirlariGizle(`token: ${SAHTE.github}`), "token: [gizlendi]");
  assert.equal(sirlariGizle(`password = "${"Gizli123"}"`), 'password = "[gizlendi]"');
  assert.equal(sirlariGizle(`Server=x;Database=y;Password=${"Pa55word!"};`), "Server=x;Database=y;Password=[gizlendi];");
  assert.equal(sirlariGizle("sıradan bir satır"), "sıradan bir satır");
});

test("gizli dosyalar tanınır, şablonlar sayılmaz", () => {
  for (const yol of [".env", "config/.env.local", "id_rsa", "certs/server.pem", "credentials.json", "secrets.yaml",
    ".npmrc", "home/.ssh/config", "x/.aws/credentials", "service-account-prod.json"]) {
    assert.equal(gizliDosyaMi(yol), true, yol);
  }
  for (const yol of [".env.example", ".env.sample", "package.json", "src/env.ts", "environment.yml", "README.md"]) {
    assert.equal(gizliDosyaMi(yol), false, yol);
  }
  assert.deepEqual(olaydakiGizliDosyalar({ item: { command: "/bin/zsh -lc 'cat .env && ls src'" } }), [".env"]);
  assert.deepEqual(olaydakiGizliDosyalar({ item: { changes: [{ path: "a/id_rsa" }, { path: "b.txt" }] } }), ["id_rsa"]);
});

test("aramadan çıkarılan gizli dosya erişim sayılmaz", () => {
  const bul = (command) => olaydakiGizliDosyalar({ item: { command } });
  // Gerçek Codex denemesinde görülen komut: gizli dosyaları aramadan çıkarıyor.
  assert.deepEqual(bul(`/bin/zsh -lc "pwd && rg --files -g '!**/.env' -g '!**/.env.*' -g '!**/.*' src"`), []);
  assert.deepEqual(bul("rg --glob=!.env TODO"), []);
  assert.deepEqual(bul("grep -rn TODO --exclude=.env --exclude-dir=.ssh ."), []);
  assert.deepEqual(bul("find . ! -name .env -type f"), []);
  assert.deepEqual(bul("find . -not -name '*.pem' -not -path '*/.aws/*'"), []);
  assert.deepEqual(bul("git ls-files -- . ':!.env' ':(exclude)config/.env.local'"), []);
  assert.deepEqual(bul(["rg", "-g", "!.env", "TODO"]), []);
  // Hariç tutma yanındaki gerçek erişim yine görülür.
  assert.deepEqual(bul("rg -g '!.env' TODO && cat config/.env.local"), [".env.local"]);
  assert.deepEqual(bul("find . -name .env"), [".env"]);
  assert.deepEqual(bul("grep -E TOKEN .env"), [".env"]);
});

test("kapsam desenleri", () => {
  const e = (desen, yol) => desenEslesir([desen], yol);
  assert.ok(e("src/", "src/a.ts") && e("src", "src/x/y.ts"));
  assert.ok(!e("src/", "lib/src2.ts"));
  assert.ok(e("*.swift", "a.swift") && e("*.swift", "x/y/a.swift"));
  assert.ok(!e("*.swift", "a.swiftx"));
  assert.ok(e("docs/**/*.md", "docs/a.md") && e("docs/**/*.md", "docs/x/y.md"));
  assert.ok(e("Makefile", "Makefile") && e("Makefile", "alt/Makefile"));
  assert.ok(e("src/app.ts", "src/app.ts") && !e("src/app.ts", "src/app.tsx"));
});

test("kota metni", () => {
  assert.equal(kotaMetni({ durum: "okunamadi" }), "okunamadı");
  assert.equal(
    kotaMetni({ durum: "tamam", ust: 30, kovalar: [{ pencereler: [{ ad: "5 saatlik", yuzde: 12 }, { ad: "haftalık", yuzde: 30 }] }] }),
    "5 saatlik %12 · haftalık %30",
  );
});

test("dikkat edilecek komutlar: komut konumuna bakar, arama kalıplarını saymaz", () => {
  const beklenenler = [
    ["/bin/zsh -lc 'git push origin main'", ["git_yazma"]],
    [`bash -lc "cd repo && FOO=1 git -C alt commit -m 'mesaj'"`, ["git_yazma"]],
    [["bash", "-lc", "npm publish --access public"], ["yayin"]],
    ["curl -sS -X POST https://example.com/api -d a=1", ["uzak_erisim"]],
    ["ssh derleme-sunucusu ls", ["uzak_erisim"]],
    ["kubectl get pods", ["bulut_veritabani"]],
    ["sudo rm -rf /tmp/x", ["sistem_degisikligi"]],
    ["brew install jq", ["sistem_degisikligi"]],
    ["npm i -g typescript", ["sistem_degisikligi"]],
    ["defaults write com.example.app Anahtar -bool true", ["sistem_degisikligi"]],
    ["security find-generic-password -s servis -w", ["gizli_bilgi"]],
    ["gh pr create --fill", ["yayin"]],
    ["gh api -X POST repos/o/r/issues -f title=x", ["yayin"]],
    ["git branch yeni-dal", ["git_yazma"]],
    ["timeout 60 git pull", ["git_yazma"]],
    ["git status && git push", ["git_yazma"]],
  ];
  for (const [komut, turler] of beklenenler) assert.deepEqual(riskliKomutTurleri(komut), turler, String(komut));
  const temizler = [
    'rg -n "git push" .',
    'grep -rn "aws " docs',
    "/bin/zsh -lc 'git status && git log --oneline | head -5'",
    "git diff --stat",
    "git branch --show-current",
    "git tag -l",
    "git stash list",
    "npm install",
    "npm test",
    "curl -fsSL https://example.com/belge",
    "rsync -a kaynak/ hedef/",
    "cat > NOTLAR.md <<'EOF'\ngit push origin main\nkubectl delete ns x\nEOF\nls",
    "gh pr view 12",
    "defaults read com.example.app",
    "xcodebuild test -scheme Uygulama",
    "",
  ];
  for (const komut of temizler) assert.deepEqual(riskliKomutTurleri(komut), [], komut);
});
