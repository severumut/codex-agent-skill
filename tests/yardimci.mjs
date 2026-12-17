// tests/yardimci.mjs — test ortamı: geçici klasörler, sahte Codex, script çalıştırma, git deposu.
// Her ortam kendi geçici ev klasörünü, veri klasörünü ve CODEX_HOME'unu kullanır; gerçek
// ~/.claude ya da ~/.codex klasörlerine dokunulmaz.

import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const KOK = join(dirname(fileURLToPath(import.meta.url)), "..");
export const SCRIPTLER = join(KOK, "codex-agent", "scripts");
export const SAHTE_CODEX = join(KOK, "tests", "sahte-codex.mjs");

function sonucuCoz(stdout) {
  try {
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}

export function ortamHazirla(sahte = {}) {
  const kok = realpathSync(mkdtempSync(join(tmpdir(), "codex-agent-test-")));
  const ev = join(kok, "ev");
  const codexEv = join(kok, "codex-ev");
  const veri = join(kok, "veri");
  mkdirSync(ev, { recursive: true });
  mkdirSync(codexEv, { recursive: true });
  chmodSync(SAHTE_CODEX, 0o755);
  const ayarYolu = join(codexEv, "sahte.json");
  writeFileSync(ayarYolu, JSON.stringify({ kota: "12,30", senaryo: "basarili", ...sahte }));
  const ortam = {
    PATH: process.env.PATH,
    HOME: ev,
    TMPDIR: process.env.TMPDIR ?? tmpdir(),
    CODEX_HOME: codexEv,
    CODEX_AGENT_HOME: veri,
    CODEX_AGENT_CODEX_BIN: SAHTE_CODEX,
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
    GIT_CONFIG_NOSYSTEM: "1",
    // Codex'e geçmemesi gereken bir değişken: kayıtta görünmemeli.
    SIZMAMALI_DEGISKEN: "codex-bunu-gormemeli",
  };
  const kayitYolu = join(codexEv, "kayit.jsonl");
  const kayitlar = () => (existsSync(kayitYolu)
    ? readFileSync(kayitYolu, "utf8").split("\n").filter(Boolean).map((s) => JSON.parse(s))
    : []);
  return {
    kok,
    ev,
    veri,
    ortam,
    sahte(ek) {
      writeFileSync(ayarYolu, JSON.stringify({ ...JSON.parse(readFileSync(ayarYolu, "utf8")), ...ek }));
    },
    kayitlar,
    execKayitlari: () => kayitlar().filter((k) => k.argv[0] === "exec"),
    calistir(script, args, ek = {}) {
      const r = spawnSync(process.execPath, [join(SCRIPTLER, script), ...args], {
        env: { ...ortam, ...ek }, encoding: "utf8", timeout: 90_000,
      });
      return { kod: r.status, sinyal: r.signal, json: sonucuCoz(r.stdout), stdout: r.stdout, stderr: r.stderr };
    },
    arkaPlanda(script, args, ek = {}) {
      const cocuk = spawn(process.execPath, [join(SCRIPTLER, script), ...args], { env: { ...ortam, ...ek } });
      let stdout = "";
      cocuk.stdout.on("data", (p) => { stdout += p; });
      cocuk.stderr.resume();
      const bitti = new Promise((coz) => {
        cocuk.on("close", (kod, sinyal) => coz({ kod, sinyal, json: sonucuCoz(stdout), stdout }));
      });
      return { cocuk, bitti };
    },
    git(cwd, ...args) {
      const r = spawnSync("git", args, { cwd, encoding: "utf8", env: { ...ortam } });
      if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`);
      return r.stdout;
    },
    /** Dosyaları yazıp ilk commit'i atar. */
    gitDeposu(klasor, dosyalar) {
      mkdirSync(klasor, { recursive: true });
      this.git(klasor, "init", "-q", "-b", "main");
      dosyalariYaz(klasor, dosyalar);
      this.git(klasor, "add", "-A");
      this.git(klasor, "commit", "-q", "-m", "ilk");
      return realpathSync(klasor);
    },
    /** relay hazirla → görev metnini yaz → relay tara. */
    isHazirla(hazirlaArgs, gorev = "# Görev\n\nSahte bir iş.\n") {
      const h = this.calistir("relay.mjs", ["hazirla", ...hazirlaArgs]);
      if (h.kod !== 0) throw new Error(`hazirla başarısız: ${h.stdout}`);
      writeFileSync(h.json.gorev_yolu, gorev);
      const t = this.calistir("relay.mjs", ["tara", "--is", h.json.is]);
      if (t.kod !== 0) throw new Error(`tara başarısız: ${t.stdout}`);
      return { is: h.json.is, hazirla: h.json, tara: t.json };
    },
  };
}

export function dosyalariYaz(klasor, dosyalar) {
  for (const [yol, icerik] of Object.entries(dosyalar)) {
    const tam = join(klasor, yol);
    mkdirSync(dirname(tam), { recursive: true });
    writeFileSync(tam, icerik);
  }
}

export function oku(yol) {
  return readFileSync(yol, "utf8");
}

export function bekle(ms) {
  return new Promise((coz) => { setTimeout(coz, ms); });
}
