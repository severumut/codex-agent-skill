#!/usr/bin/env node
// tests/sahte-codex.mjs — testler için sahte `codex` komutu. Ağa çıkmaz, OpenAI'a bağlanmaz.
//
// relay Codex'i temizlenmiş bir ortamla başlattığı için davranış ortam değişkeniyle değil,
// $CODEX_HOME/sahte.json dosyasıyla belirlenir. Her çağrı $CODEX_HOME/kayit.jsonl'e yazılır
// (argv, çalışma klasörü, ortam değişkeni adları ve exec'e giden metin).
//
// sahte.json alanları:
//   kota         "12,30" (5 saatlik ve haftalık yüzde) | "okunamaz" | "dolu"
//   kota_artisi  basarili senaryosu bitince 5 saatlik yüzdeye eklenir
//   giris        "var" | "yok"
//   senaryo      exec davranışı: basarili, sema_disi, hata, model_yok, yavas, gizli, engel, dosya_yaz,
//                kota_bitti, cikti, sir_sizdir, web
//   bekleme_ms   yavas senaryosunun beklemesi

import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const EV = process.env.CODEX_HOME;
if (!EV) {
  process.stderr.write("sahte codex: CODEX_HOME tanımlı değil\n");
  process.exit(97);
}
const AYAR_YOLU = join(EV, "sahte.json");
const argv = process.argv.slice(2);

const seviyeler = (liste) => liste.map((effort) => ({ effort, description: `${effort} düzey` }));
const TUM_DUZEYLER = ["low", "medium", "high", "xhigh", "max", "ultra"];
const FAST = (aciklama) => [{ id: "priority", name: "Fast", description: aciklama }];
const MODELLER = [
  {
    slug: "gpt-9-astra", display_name: "GPT-9 Astra", description: "En yetenekli sahte model", context_window: 272000,
    default_reasoning_level: "low", supported_reasoning_levels: seviyeler(TUM_DUZEYLER), visibility: "list", priority: 1,
    service_tiers: FAST("2x hız, daha fazla kullanım"), additional_speed_tiers: ["fast"],
  },
  {
    slug: "gpt-9-sol", display_name: "GPT-9 Sol", description: "Günlük işler", context_window: 500000,
    default_reasoning_level: "medium", supported_reasoning_levels: seviyeler(TUM_DUZEYLER), visibility: "list", priority: 2,
    service_tiers: FAST("2x hız, daha fazla kullanım"), additional_speed_tiers: ["fast"],
  },
  {
    slug: "gpt-8.5-sol", display_name: "GPT-8.5 Sol", description: "Önceki sol", context_window: 400000,
    default_reasoning_level: "medium", supported_reasoning_levels: seviyeler(TUM_DUZEYLER), visibility: "list", priority: 5,
  },
  {
    slug: "gpt-9-luna", display_name: "GPT-9 Luna", description: "Hızlı ve ucuz", context_window: 272000,
    default_reasoning_level: "medium", supported_reasoning_levels: seviyeler(TUM_DUZEYLER.slice(0, 5)), visibility: "list",
    priority: 3, service_tiers: FAST("1.5x hız"),
  },
  {
    slug: "gpt-9-terra", display_name: "GPT-9 Terra", description: "Görsel işler", context_window: 500000,
    default_reasoning_level: "low", supported_reasoning_levels: seviyeler(TUM_DUZEYLER), visibility: "list", priority: 4,
  },
  {
    slug: "gpt-7-sol", display_name: "GPT-7 Sol", description: "Eski", context_window: 200000,
    default_reasoning_level: "medium", supported_reasoning_levels: seviyeler(["low", "medium", "high"]), visibility: "list",
    priority: 9, upgrade: { model: "gpt-9-sol", migration_markdown: "", retirement_at: "2027-01-15T20:00:00Z" },
  },
  {
    slug: "gpt-yedek", display_name: "Yedek", description: "Gizli", context_window: 128000,
    default_reasoning_level: "medium", supported_reasoning_levels: seviyeler(["medium"]), visibility: "hide", priority: 99,
  },
];

function ayarOku() {
  try {
    return JSON.parse(readFileSync(AYAR_YOLU, "utf8"));
  } catch {
    return {};
  }
}

function kaydet(kayit) {
  const satir = { zaman: Date.now(), cwd: process.cwd(), ortam: Object.keys(process.env).sort(), argv, ...kayit };
  appendFileSync(join(EV, "kayit.jsonl"), `${JSON.stringify(satir)}\n`);
}

function kotaYaniti(kota) {
  const dolu = kota === "dolu";
  const [bes, hafta] = dolu ? [100, 64] : String(kota).split(",").map(Number);
  const simdi = Math.floor(Date.now() / 1000);
  return {
    rateLimits: {
      limitId: "codex",
      primary: { usedPercent: bes, windowDurationMins: 300, resetsAt: simdi + 3600 },
      secondary: { usedPercent: hafta, windowDurationMins: 10080, resetsAt: simdi + 3 * 86400 },
      planType: "pro",
      rateLimitReachedType: dolu ? "rate_limit_reached" : null,
      credits: { hasCredits: false, unlimited: false, balance: "0" },
    },
    rateLimitsByLimitId: null,
    ordinaryUsageAllowed: !dolu,
    rateLimitResetCredits: { availableCount: 1 },
    // Çıktıya hiç sızmaması gereken alanlar:
    accountId: "acct_sahte_0001",
    email: "sahte.kisi@ornek-sirket.com",
  };
}

function appServer() {
  kaydet({});
  const yaz = (mesaj) => process.stdout.write(`${JSON.stringify(mesaj)}\n`);
  let tampon = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (parca) => {
    tampon += parca;
    let i;
    while ((i = tampon.indexOf("\n")) !== -1) {
      const satir = tampon.slice(0, i).trim();
      tampon = tampon.slice(i + 1);
      if (!satir) continue;
      const m = JSON.parse(satir);
      if (m.method === "initialize") {
        yaz({ method: "sahte/bildirim", params: { not: "yanıttan önce gelen bildirim" } });
        yaz({ id: m.id, result: { userAgent: "sahte-codex" } });
      } else if (m.method === "account/rateLimits/read") {
        const kota = ayarOku().kota ?? "12,30";
        if (kota === "okunamaz") yaz({ id: m.id, error: { code: -32000, message: "kota okunamadı (sahte)" } });
        else yaz({ id: m.id, result: kotaYaniti(kota) });
      } else if (m.method === "model/list") {
        yaz({
          id: m.id,
          result: {
            data: MODELLER.map((x) => ({
              id: x.slug, displayName: x.display_name, description: x.description, hidden: x.visibility !== "list",
              defaultReasoningEffort: x.default_reasoning_level,
              supportedReasoningEfforts: x.supported_reasoning_levels.map((s) => ({ reasoningEffort: s.effort })),
            })),
            nextCursor: null,
          },
        });
      } else if (m.id !== undefined && m.method) {
        yaz({ id: m.id, error: { code: -32601, message: `bilinmeyen yöntem: ${m.method}` } });
      }
    }
  });
  process.stdin.on("end", () => process.exit(0));
}

function tumGirdi() {
  return new Promise((coz) => {
    let veri = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (p) => { veri += p; });
    process.stdin.on("end", () => coz(veri));
  });
}

const rapor = (ek = {}) => ({
  durum: "tamamlandi",
  ozet: "Sahte iş tamamlandı.",
  yapilanlar: ["sahte adım"],
  dosyalar: [],
  kanitlar: [{ tur: "komut", aciklama: "3 testin 3'ü geçti", referans: "npm test" }],
  kaynaklar: [],
  bulgular: [],
  belirsizlikler: [],
  yapilamayanlar: [],
  ...ek,
});

async function exec() {
  const girdi = await tumGirdi();
  kaydet({ girdi });
  const ayar = ayarOku();
  const senaryo = ayar.senaryo ?? "basarili";
  const oSira = argv.indexOf("-o");
  const sonMesajYolu = oSira >= 0 ? argv[oSira + 1] : null;
  const resumeSira = argv.indexOf("resume");
  const thread = resumeSira >= 0 ? argv[resumeSira + 1] : "thr_sahte_1";
  const olay = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
  const komut = (command, aggregated_output, exit_code) => olay({
    type: "item.completed", item: { id: `k${Math.random()}`, type: "command_execution", command, aggregated_output, exit_code, status: "completed" },
  });
  const bitir = (son, { kod = 0 } = {}) => {
    const metin = typeof son === "string" ? son : JSON.stringify(son);
    if (sonMesajYolu) writeFileSync(sonMesajYolu, metin);
    olay({ type: "item.completed", item: { id: "m1", type: "agent_message", text: metin } });
    olay({ type: "turn.completed", usage: { input_tokens: 1200, cached_input_tokens: 200, output_tokens: 340, reasoning_output_tokens: 120 } });
    process.exitCode = kod;
  };
  const basarisiz = (mesaj) => {
    olay({ type: "error", message: mesaj });
    olay({ type: "turn.failed", error: { message: mesaj } });
    process.stderr.write(`ERROR: ${mesaj}\n`);
    process.exitCode = 1;
  };
  olay({ type: "thread.started", thread_id: thread });
  olay({ type: "turn.started" });
  switch (senaryo) {
    case "basarili": {
      komut("/bin/zsh -lc 'npm test'", "ok 3 tests", 0);
      if (ayar.kota_artisi && /^\d+,\d+$/.test(ayar.kota ?? "")) {
        const [bes, hafta] = ayar.kota.split(",").map(Number);
        writeFileSync(AYAR_YOLU, JSON.stringify({ ...ayar, kota: `${bes + ayar.kota_artisi},${hafta + 1}` }));
      }
      bitir(rapor());
      break;
    }
    case "sema_disi":
      bitir("Tamamdır, işi bitirdim.");
      break;
    case "hata":
      process.stderr.write("stream disconnected before completion\n");
      basarisiz("unexpected status 500 Internal Server Error");
      break;
    case "model_yok":
      basarisiz("The model `gpt-yok` does not exist or you do not have access to it.");
      break;
    case "yavas":
      komut("/bin/zsh -lc 'sleep 1'", "", 0);
      await new Promise((coz) => { setTimeout(coz, ayar.bekleme_ms ?? 30_000); });
      bitir(rapor());
      break;
    case "gizli":
      komut("/bin/zsh -lc 'cat .env'", "", 0);
      bitir(rapor());
      break;
    case "engel":
      komut("curl https://example.com", "curl: (6) Could not resolve host: example.com", 6);
      komut("touch /etc/sahte", "touch: /etc/sahte: Operation not permitted", 1);
      bitir(rapor({ durum: "kismen", yapilamayanlar: ["internete çıkılamadı"] }));
      break;
    case "dosya_yaz": {
      const yaz = (yol, icerik) => {
        mkdirSync(dirname(yol), { recursive: true });
        writeFileSync(yol, icerik);
      };
      if (existsSync("degistir.txt")) yaz("degistir.txt", `${readFileSync("degistir.txt", "utf8")}codex satırı\n`);
      yaz("yeni/olusturuldu.txt", "yeni dosya\n");
      if (existsSync("silinecek.txt")) rmSync("silinecek.txt");
      if (existsSync("izlenmeyen.txt")) yaz("izlenmeyen.txt", "codex değiştirdi\n");
      yaz("kapsam-disi.md", "izinsiz değişiklik\n");
      olay({
        type: "item.completed",
        item: { id: "f1", type: "file_change", status: "completed", changes: [{ path: "degistir.txt", kind: "update" }, { path: "yeni/olusturuldu.txt", kind: "add" }] },
      });
      bitir(rapor({ dosyalar: [{ yol: "degistir.txt", islem: "degisti", aciklama: "satır eklendi" }] }));
      break;
    }
    case "kota_bitti":
      writeFileSync(AYAR_YOLU, JSON.stringify({ ...ayar, kota: "dolu" }));
      basarisiz("You've hit your usage limit. Try again later.");
      break;
    case "cikti":
      writeFileSync("rapor.md", "# Sahte rapor\n\nİçerik.\n");
      bitir(rapor({ dosyalar: [{ yol: "rapor.md", islem: "eklendi", aciklama: "rapor yazıldı" }] }));
      break;
    case "sir_sizdir":
      bitir(rapor({ ozet: `Ayarlarda şu token geçiyor: ${"gh"}${"p_"}${"B".repeat(36)}` }));
      break;
    case "riskli":
      komut("/bin/zsh -lc 'git push origin main'", "", 0);
      komut("/bin/zsh -lc 'npm publish'", "", 0);
      komut("curl -X POST https://example.com/api -d a=1", "", 0);
      komut("kubectl get pods", "error: no context", 1);
      komut("/bin/zsh -lc 'swift test'", "ok", 0);
      bitir(rapor());
      break;
    case "web":
      // Codex 0.167 biçimi: `query` görüntü metnidir; çok sorgulu aramada sorguların hepsi `action.queries`'te.
      olay({ type: "item.completed", item: { id: "w1", type: "web_search", query: "birinci sorgu ...", action: {
        type: "search", queries: ["birinci sorgu", "ikinci sorgu", `anahtar ${"gh"}${"p_"}${"C".repeat(36)}`],
      } } });
      olay({ type: "item.completed", item: { id: "w2", type: "web_search", query: "https://example.com/belge", action: { type: "open_page", url: "https://example.com/belge" } } });
      olay({ type: "item.completed", item: { id: "w3", type: "web_search", query: "", action: { type: "other" } } });
      olay({ type: "item.completed", item: { id: "w4", type: "web_search", query: "eski biçim sorgu" } });
      bitir(rapor({ kaynaklar: [{ baslik: "Sahte kaynak", url: "https://example.com/kaynak", tarih: null, kullanildigi_yer: "özet" }] }));
      break;
    default:
      basarisiz(`bilinmeyen sahte senaryo: ${senaryo}`);
  }
}

if (argv[0] === "--version") {
  kaydet({});
  process.stdout.write("codex-cli 0.167.2\n");
} else if (argv[0] === "login" && argv[1] === "status") {
  kaydet({});
  // Gerçek Codex burada hesap bilgisi yazabilir; skill bu çıktıyı okumamalı.
  process.stdout.write("Logged in as sahte.kisi@ornek-sirket.com\n");
  process.exitCode = ayarOku().giris === "yok" ? 1 : 0;
} else if (argv[0] === "debug" && argv[1] === "models") {
  kaydet({});
  process.stdout.write(`${JSON.stringify({ models: MODELLER })}\n`);
} else if (argv[0] === "app-server") {
  appServer();
} else if (argv[0] === "exec") {
  await exec();
} else {
  process.stderr.write(`sahte codex: bilinmeyen komut: ${argv.join(" ")}\n`);
  process.exitCode = 2;
}
