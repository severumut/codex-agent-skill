// codex-agent · scripts/ortak.mjs
//
// relay.mjs, durum.mjs ve anlik.mjs'in paylaştığı yardımcılar: veri klasörü, ayarlar, iş kaydı,
// Codex app-server istemcisi (kota ve model kataloğu), görev metni taraması, proje kilidi,
// geçmiş kaydı, git çağrıları ve klasör gezme.
//
// Güven duruşu: bu dosya ağa kendisi çıkmaz, kimlik bilgisi okumaz ya da yazmaz. Yalnızca `codex`
// ve `git` süreçlerini başlatır; Codex süreçleri temizlenmiş bir ortamla başlar.

import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync, chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync,
  unlinkSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, sep } from "node:path";

export const SURUM = "0.1.0";
export const VERI_KOK = process.env.CODEX_AGENT_HOME || join(homedir(), ".claude", "codex-agent");
export const CODEX = process.env.CODEX_AGENT_CODEX_BIN || "codex";
export const EN_DUSUK_CODEX = "0.167.0";
export const IS_ID = /^\d{8}-\d{6}-[0-9a-f]{4}$/;
export const GUVENLI_MODEL = /^[A-Za-z0-9][A-Za-z0-9._:/-]*$/;
export const YALIN_DEGER = /^[a-z][a-z0-9_-]*$/i;

export class KullanimHatasi extends Error {}

/**
 * Veri klasörünü yalnızca kullanıcıya açık (0700) hazırlar. İş klasörlerinde görev metinleri ve
 * proje dosyalarının yedekleri durur; aynı makinedeki başka kullanıcılar okuyamamalı.
 */
export function veriKokuHazirla() {
  mkdirSync(VERI_KOK, { recursive: true, mode: 0o700 });
  try { chmodSync(VERI_KOK, 0o700); } catch { /* sahibi başkaysa olduğu gibi kalır */ }
  return VERI_KOK;
}

// ---------------------------------------------------------------- çıktı ve argümanlar

export function yazdir(nesne) {
  process.stdout.write(`${JSON.stringify(nesne, null, 2)}\n`);
}

export function atomikYaz(yol, nesne) {
  const gecici = `${yol}.${process.pid}.tmp`;
  writeFileSync(gecici, `${JSON.stringify(nesne, null, 2)}\n`, "utf8");
  renameSync(gecici, yol);
}

export function jsonOku(yol, varsayilan = null) {
  try {
    return JSON.parse(readFileSync(yol, "utf8"));
  } catch {
    return varsayilan;
  }
}

/**
 * `--ad deger`, `--bayrak` ve tekrarlanabilir `--ad deger` biçimlerini okur. Tanımlanmamış bir
 * seçenek kullanım hatasıdır: yanlış yazılmış bir bayrak bir sonraki değeri yutmasın.
 */
export function argumanlar(argv, { degerli = [], bayraklar = [], coklu = [] } = {}) {
  const sonuc = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) {
      sonuc._.push(arg);
      continue;
    }
    const ad = arg.slice(2);
    if (bayraklar.includes(ad)) {
      sonuc[ad] = true;
      continue;
    }
    if (!degerli.includes(ad) && !coklu.includes(ad)) throw new KullanimHatasi(`bilinmeyen seçenek: --${ad}`);
    const deger = argv[i + 1];
    if (deger === undefined) throw new KullanimHatasi(`--${ad} bir değer bekliyor`);
    i += 1;
    if (coklu.includes(ad)) (sonuc[ad] ||= []).push(deger);
    else sonuc[ad] = deger;
  }
  return sonuc;
}

/** Komutun ana işlevini çalıştırır; hataları tek bir JSON nesnesi olarak yazar. */
export function calistirAna(ana) {
  Promise.resolve()
    .then(ana)
    .catch((hata) => {
      if (hata instanceof KullanimHatasi) {
        yazdir({ hata: hata.message });
        process.exitCode = 2;
        return;
      }
      yazdir({ hata: `beklenmeyen hata: ${hata?.message ?? hata}` });
      process.exitCode = 1;
    });
}

const ZAMAN_BICIMI = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export function yerelZaman(ms) {
  return Number.isFinite(ms) ? ZAMAN_BICIMI.format(new Date(ms)) : null;
}

export function sureMetni(saniye) {
  if (!Number.isFinite(saniye)) return null;
  const s = Math.round(saniye);
  if (s < 60) return `${s} saniye`;
  if (s < 3600) return `${Math.round(s / 60)} dakika`;
  return `${Math.floor(s / 3600)} sa ${Math.round((s % 3600) / 60)} dk`;
}

/** Kullanıcıya gösterilen yollarda ev klasörünü ~ ile kısaltır. */
export function kisaYol(yol) {
  const ev = homedir();
  if (typeof yol !== "string") return yol ?? null;
  return yol === ev || yol.startsWith(`${ev}${sep}`) ? `~${yol.slice(ev.length)}` : yol;
}

export function surumKarsilastir(a, b) {
  const x = typeof a === "string" ? a.split(".").map(Number) : a;
  const y = typeof b === "string" ? b.split(".").map(Number) : b;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) {
    const fark = (x[i] ?? 0) - (y[i] ?? 0);
    if (fark) return fark;
  }
  return 0;
}

// ---------------------------------------------------------------- ayarlar

export const VARSAYILAN_AYARLAR = Object.freeze({
  esik_uyari: 70,
  esik_dur: 90,
  kota_dolunca: "sor",
  sure_dk: { yaptir: 30, arastir: 20, danis: 15 },
  saklama_gun: 7,
  buyuk_cikti: { satir: 400, dosya: 20 },
  en_fazla_duzeltme_turu: 2,
  hizli_katman_degeri: "fast",
  katalog_gecerlilik_saat: 24,
  ic_alanlar: [],
  model_duzeltmeleri: {},
  kalibrasyon_tarihi: null,
});

const tamsayi = (v, en_az, en_cok) => Number.isInteger(v) && v >= en_az && v <= en_cok;

/** ~/.claude/codex-agent/ayarlar.json'u varsayılanlarla birleştirir; geçersiz değerleri uyarıyla atlar. */
export function ayarlariOku() {
  const dosya = join(VERI_KOK, "ayarlar.json");
  const ayarlar = structuredClone(VARSAYILAN_AYARLAR);
  const uyarilar = [];
  if (!existsSync(dosya)) return { ayarlar, uyarilar, dosya, dosya_var: false };
  let ham;
  try {
    ham = JSON.parse(readFileSync(dosya, "utf8"));
  } catch (hata) {
    uyarilar.push(`ayarlar.json okunamadı, varsayılanlar kullanılıyor: ${hata.message}`);
    return { ayarlar, uyarilar, dosya, dosya_var: true };
  }
  if (!ham || typeof ham !== "object" || Array.isArray(ham)) {
    uyarilar.push("ayarlar.json bir JSON nesnesi değil; varsayılanlar kullanılıyor");
    return { ayarlar, uyarilar, dosya, dosya_var: true };
  }
  for (const [anahtar, deger] of Object.entries(ham)) {
    const gecersiz = (ad = anahtar) => uyarilar.push(`geçersiz değer yok sayıldı: ${ad}`);
    switch (anahtar) {
      case "esik_uyari":
      case "esik_dur":
        if (tamsayi(deger, 1, 100)) ayarlar[anahtar] = deger; else gecersiz();
        break;
      case "kota_dolunca":
        if (["sor", "claude_yapsin"].includes(deger)) ayarlar.kota_dolunca = deger; else gecersiz();
        break;
      case "sure_dk":
        if (deger && typeof deger === "object") {
          for (const fiil of ["yaptir", "arastir", "danis"]) {
            if (!(fiil in deger)) continue;
            if (tamsayi(deger[fiil], 1, 240)) ayarlar.sure_dk[fiil] = deger[fiil];
            else gecersiz(`sure_dk.${fiil}`);
          }
        } else gecersiz();
        break;
      case "saklama_gun":
        if (tamsayi(deger, 1, 90)) ayarlar.saklama_gun = deger; else gecersiz();
        break;
      case "buyuk_cikti":
        if (deger && typeof deger === "object") {
          for (const alt of ["satir", "dosya"]) {
            if (!(alt in deger)) continue;
            if (tamsayi(deger[alt], 1, 1_000_000)) ayarlar.buyuk_cikti[alt] = deger[alt];
            else gecersiz(`buyuk_cikti.${alt}`);
          }
        } else gecersiz();
        break;
      case "en_fazla_duzeltme_turu":
        if (tamsayi(deger, 0, 5)) ayarlar.en_fazla_duzeltme_turu = deger; else gecersiz();
        break;
      case "hizli_katman_degeri":
        if (typeof deger === "string" && YALIN_DEGER.test(deger)) ayarlar.hizli_katman_degeri = deger; else gecersiz();
        break;
      case "katalog_gecerlilik_saat":
        if (tamsayi(deger, 1, 720)) ayarlar.katalog_gecerlilik_saat = deger; else gecersiz();
        break;
      case "ic_alanlar":
        if (Array.isArray(deger) && deger.every((a) => typeof a === "string" && /^[a-z0-9][a-z0-9.-]*\.[a-z0-9-]+$/i.test(a))) {
          ayarlar.ic_alanlar = deger.map((a) => a.toLowerCase());
        } else gecersiz();
        break;
      case "model_duzeltmeleri":
        if (deger && typeof deger === "object" && !Array.isArray(deger)) ayarlar.model_duzeltmeleri = deger; else gecersiz();
        break;
      case "kalibrasyon_tarihi":
        if (deger === null || (typeof deger === "string" && !Number.isNaN(Date.parse(deger)))) ayarlar.kalibrasyon_tarihi = deger;
        else gecersiz();
        break;
      default:
        uyarilar.push(`bilinmeyen ayar yok sayıldı: ${anahtar}`);
    }
  }
  if (ayarlar.esik_uyari >= ayarlar.esik_dur) {
    uyarilar.push("esik_uyari, esik_dur'dan küçük olmalı; iki eşik de varsayılana döndü");
    ayarlar.esik_uyari = VARSAYILAN_AYARLAR.esik_uyari;
    ayarlar.esik_dur = VARSAYILAN_AYARLAR.esik_dur;
  }
  return { ayarlar, uyarilar, dosya, dosya_var: true };
}

// ---------------------------------------------------------------- ortam ve Codex sürümü

// Codex'e geçen ortam değişkenleri. Geri kalanı (token'lar, bulut kimlikleri vb.) Codex'e ve onun
// çalıştırdığı komutlara geçmez. Vekil sunucu ve sertifika değişkenleri, kurum ağlarında Codex'in
// OpenAI'a ulaşabilmesi için korunur.
const KORUNAN_ORTAM = [
  "PATH", "HOME", "USER", "LOGNAME", "SHELL", "LANG", "LC_ALL", "LC_CTYPE", "TERM", "TMPDIR", "TZ",
  "CODEX_HOME", "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "ALL_PROXY", "http_proxy", "https_proxy",
  "no_proxy", "all_proxy", "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS",
];

export function temizOrtam() {
  return Object.fromEntries(
    KORUNAN_ORTAM.filter((ad) => process.env[ad] !== undefined).map((ad) => [ad, process.env[ad]]),
  );
}

export function codexSurumu() {
  const r = spawnSync(CODEX, ["--version"], {
    encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", env: temizOrtam(),
  });
  if (r.error?.code === "ENOENT") return { var: false };
  if (r.error || r.status !== 0) {
    return { var: true, calisiyor: false, hata: r.error?.message ?? `çıkış kodu ${r.status}` };
  }
  const surum = /(\d+\.\d+\.\d+)/.exec(r.stdout)?.[1] ?? null;
  return {
    var: true,
    calisiyor: true,
    surum,
    dogrulanmis_surum: surum ? surumKarsilastir(surum, EN_DUSUK_CODEX) >= 0 : null,
  };
}

// ---------------------------------------------------------------- Codex app-server

/**
 * `codex app-server`ı başlatır, el sıkışır, istekleri gönderir ve yanıtları sırayla toplar.
 * Yalnızca okuma çağrıları için kullanılır (kota, model listesi); kotadan harcamaz.
 */
export function appServer(istekler, { zamanAsimiMs = 20_000 } = {}) {
  return new Promise((coz) => {
    const yanitlar = new Array(istekler.length).fill(null);
    let kalan = istekler.length;
    let bitti = false;
    let tampon = "";
    let cocuk = null;
    const bitir = (ek = {}) => {
      if (bitti) return;
      bitti = true;
      clearTimeout(zamanlayici);
      try { cocuk?.kill("SIGTERM"); } catch { /* süreç zaten kapanmış */ }
      coz({ yanitlar, ...ek });
    };
    const zamanlayici = setTimeout(() => bitir({ zaman_asimi: true }), zamanAsimiMs);
    try {
      cocuk = spawn(CODEX, ["app-server"], { stdio: ["pipe", "pipe", "ignore"], env: temizOrtam() });
    } catch (hata) {
      bitir({ codex_yok: hata.code === "ENOENT", hata: hata.message });
      return;
    }
    cocuk.on("error", (hata) => bitir({ codex_yok: hata.code === "ENOENT", hata: hata.message }));
    cocuk.on("exit", () => bitir({ erken_kapandi: true }));
    cocuk.stdin.on("error", () => {});
    const gonder = (mesaj) => {
      try { cocuk.stdin.write(`${JSON.stringify(mesaj)}\n`); } catch { /* kapanmış boru */ }
    };
    cocuk.stdout.setEncoding("utf8");
    cocuk.stdout.on("data", (parca) => {
      tampon += parca;
      let satirSonu;
      while ((satirSonu = tampon.indexOf("\n")) !== -1) {
        const satir = tampon.slice(0, satirSonu).trim();
        tampon = tampon.slice(satirSonu + 1);
        if (!satir) continue;
        let mesaj;
        try { mesaj = JSON.parse(satir); } catch { continue; }
        if (mesaj.method !== undefined) continue; // sunucunun bildirimleri ve kendi istekleri
        if (mesaj.id === 1) {
          if (mesaj.error) { bitir({ hata: "app-server el sıkışmayı reddetti" }); return; }
          gonder({ method: "initialized" });
          istekler.forEach((istek, i) => gonder({ id: i + 2, method: istek.method, params: istek.params ?? {} }));
          if (kalan === 0) bitir();
        } else if (Number.isInteger(mesaj.id) && mesaj.id >= 2 && mesaj.id < istekler.length + 2) {
          const sira = mesaj.id - 2;
          if (yanitlar[sira] !== null) continue;
          yanitlar[sira] = mesaj.error ? { error: mesaj.error } : { result: mesaj.result };
          kalan -= 1;
          if (kalan === 0) bitir();
        }
      }
    });
    gonder({ id: 1, method: "initialize", params: { clientInfo: { name: "codex-agent", version: SURUM } } });
  });
}

// ---------------------------------------------------------------- kota

function pencereAdi(dakika) {
  if (!dakika) return "pencere";
  if (dakika === 300) return "5 saatlik";
  if (dakika === 10_080) return "haftalık";
  if (dakika % 1440 === 0) return `${dakika / 1440} günlük`;
  if (dakika % 60 === 0) return `${dakika / 60} saatlik`;
  return `${dakika} dakikalık`;
}

function zamanMs(deger) {
  if (deger === null || deger === undefined) return null;
  if (typeof deger === "number") return deger > 1e12 ? deger : deger * 1000;
  const ms = Date.parse(deger);
  return Number.isNaN(ms) ? null : ms;
}

function pencereOzeti(pencere) {
  const ms = zamanMs(pencere.resetsAt);
  return {
    ad: pencereAdi(pencere.windowDurationMins),
    yuzde: Number(pencere.usedPercent) || 0,
    sure_dk: pencere.windowDurationMins ?? null,
    sifirlanma: ms ? new Date(ms).toISOString() : null,
    sifirlanma_yerel: yerelZaman(ms),
  };
}

/**
 * Codex kotasını okur. E-posta ve hesap kimliği gibi alanlar hiçbir zaman çıktıya girmez.
 * Limit sıfırlama hakkı yalnızca sayı olarak bildirilir; skill bu hakkı kullanmaz.
 */
export async function kotaOku(ayarlar) {
  const yanit = await appServer([{ method: "account/rateLimits/read" }]);
  if (yanit.codex_yok) return { durum: "codex_yok", seviye: "okunamadi" };
  const ilk = yanit.yanitlar[0];
  if (!ilk || ilk.error) {
    const neden = ilk?.error?.message ?? (yanit.zaman_asimi ? "zaman aşımı" : yanit.hata ?? "yanıt alınamadı");
    return { durum: "okunamadi", seviye: "okunamadi", neden: String(neden).slice(0, 200) };
  }
  const sonuc = ilk.result ?? {};
  const kovalar = [];
  const kovaEkle = (ad, anlik) => {
    if (!anlik) return;
    kovalar.push({
      ad,
      plan: anlik.planType ?? null,
      limite_ulasildi: anlik.rateLimitReachedType ?? null,
      pencereler: [anlik.primary, anlik.secondary].filter(Boolean).map(pencereOzeti),
    });
  };
  const anaKova = sonuc.rateLimits?.limitId ?? "codex";
  kovaEkle(anaKova, sonuc.rateLimits);
  for (const [ad, anlik] of Object.entries(sonuc.rateLimitsByLimitId ?? {})) if (ad !== anaKova) kovaEkle(ad, anlik);
  const pencereler = kovalar.flatMap((kova) => kova.pencereler);
  const ulasildi = kovalar.some((kova) => kova.limite_ulasildi) || sonuc.ordinaryUsageAllowed === false;
  const ust = ulasildi ? 100 : pencereler.reduce((en_buyuk, p) => Math.max(en_buyuk, p.yuzde), 0);
  let seviye = "normal";
  if (ust >= 100) seviye = "dolu";
  else if (ust >= ayarlar.esik_dur) seviye = "dur";
  else if (ust >= ayarlar.esik_uyari) seviye = "uyari";
  // Bir iş ancak eşiği aşan pencerelerin hepsi sıfırlanınca gönderilebilir: en geç sıfırlananı göster.
  const asanlar = pencereler.filter((p) => p.yuzde >= ayarlar.esik_dur && p.sifirlanma).map((p) => p.sifirlanma).sort();
  const acilis = asanlar.length ? asanlar.at(-1) : null;
  return {
    durum: "tamam",
    plan: kovalar[0]?.plan ?? null,
    ust,
    seviye,
    esikler: { uyari: ayarlar.esik_uyari, dur: ayarlar.esik_dur },
    kovalar,
    acilis,
    acilis_yerel: acilis ? yerelZaman(Date.parse(acilis)) : null,
    sifirlama_hakki: sonuc.rateLimitResetCredits?.availableCount ?? null,
    ek_kredi: sonuc.rateLimits?.credits
      ? { var: Boolean(sonuc.rateLimits.credits.hasCredits), sinirsiz: Boolean(sonuc.rateLimits.credits.unlimited) }
      : null,
    okundu: new Date().toISOString(),
  };
}

/** Geçmiş kaydı ve sonuç için kotanın kısa hâli. */
export function kotaKisa(kota) {
  if (!kota || kota.durum !== "tamam") return null;
  return { ust: kota.ust, pencereler: (kota.kovalar[0]?.pencereler ?? []).map((p) => ({ ad: p.ad, yuzde: p.yuzde })) };
}

/** Kartlar için: "5 saatlik %12 · haftalık %30". */
export function kotaMetni(kota) {
  if (!kota || kota.durum !== "tamam") return "okunamadı";
  const pencereler = kota.kovalar[0]?.pencereler ?? [];
  if (!pencereler.length) return `%${kota.ust}`;
  return pencereler.map((p) => `${p.ad} %${p.yuzde}`).join(" · ");
}

// ---------------------------------------------------------------- model kataloğu

export const AILELER = ["astra", "sol", "luna", "terra"];

export function aileVeSurum(id) {
  const eslesme = /^gpt-(\d+(?:\.\d+)*)-([a-z]+)$/.exec(String(id));
  if (!eslesme) return { aile: null, surum: null };
  return { aile: AILELER.includes(eslesme[2]) ? eslesme[2] : null, surum: eslesme[1].split(".").map(Number) };
}

const isoZaman = (deger) => {
  const ms = zamanMs(deger);
  return ms ? new Date(ms).toISOString() : null;
};

function debugModeli(m) {
  return {
    id: m.slug,
    ad: m.display_name ?? m.slug,
    aciklama: m.description ?? "",
    gorunur: m.visibility ? m.visibility === "list" : true,
    baglam: m.context_window ?? m.max_context_window ?? null,
    varsayilan_duzey: m.default_reasoning_level ?? null,
    duzeyler: (m.supported_reasoning_levels ?? []).map((x) => (typeof x === "string" ? x : x?.effort)).filter(Boolean),
    hizli_katmanlar: (m.service_tiers ?? []).map((t) => ({ id: t.id, ad: t.name, aciklama: t.description })),
    emeklilik: isoZaman(m.upgrade?.retirement_at),
    yerine: m.upgrade?.model ?? null,
  };
}

function appServerModeli(m) {
  return {
    id: m.id ?? m.model,
    ad: m.displayName ?? m.id,
    aciklama: m.description ?? "",
    gorunur: !m.hidden,
    baglam: null,
    varsayilan_duzey: m.defaultReasoningEffort ?? null,
    duzeyler: (m.supportedReasoningEfforts ?? []).map((x) => (typeof x === "string" ? x : x?.reasoningEffort)).filter(Boolean),
    hizli_katmanlar: (m.serviceTiers ?? []).map((t) => ({ id: t.id, ad: t.name, aciklama: t.description })),
    emeklilik: isoZaman(m.upgradeInfo?.retirementAt),
    yerine: m.upgradeInfo?.model ?? m.upgrade ?? null,
  };
}

/** Önbellekteki kataloğu süresine bakmadan okur (hızlı kontroller için). */
export function katalogOnbellegi() {
  return jsonOku(join(VERI_KOK, "katalog.json"));
}

/**
 * Codex'in model kataloğunu okur ve ailelere ayırır. Model adları skill'e yazılmaz; her ailenin
 * katalogdaki en yeni, görünür ve emekliye ayrılmayacak modeli "güncel" sayılır.
 * Önce `codex debug models` (bağlam penceresini de verir), olmazsa app-server `model/list` denenir.
 */
export async function katalogOku({ yenile = false, ayarlar = VARSAYILAN_AYARLAR } = {}) {
  const dosya = join(VERI_KOK, "katalog.json");
  const onbellek = jsonOku(dosya);
  const gecerlilikMs = ayarlar.katalog_gecerlilik_saat * 3_600_000;
  if (!yenile && onbellek?.okundu && Date.now() - Date.parse(onbellek.okundu) < gecerlilikMs) {
    return { ...onbellek, onbellekten: true };
  }
  let modeller = null;
  let kaynak = null;
  const debug = spawnSync(CODEX, ["debug", "models"], {
    encoding: "utf8", timeout: 30_000, killSignal: "SIGKILL", env: temizOrtam(), maxBuffer: 256 * 1024 * 1024,
  });
  if (debug.error?.code === "ENOENT") return { durum: "codex_yok" };
  if (debug.status === 0) {
    try {
      modeller = (JSON.parse(debug.stdout).models ?? []).map(debugModeli).filter((m) => m.id);
      kaynak = "codex debug models";
    } catch {
      modeller = null;
    }
  }
  if (!modeller?.length) {
    const yanit = await appServer([{ method: "model/list", params: { includeHidden: true } }]);
    const veri = yanit.yanitlar?.[0]?.result?.data;
    if (Array.isArray(veri)) {
      modeller = veri.map(appServerModeli).filter((m) => m.id);
      kaynak = "app-server model/list";
    }
  }
  if (!modeller?.length) {
    if (onbellek) return { ...onbellek, onbellekten: true, uyari: "katalog yenilenemedi; son kayıt gösteriliyor" };
    return { durum: "okunamadi" };
  }
  const aileler = {};
  for (const aile of AILELER) {
    const uyeler = modeller
      .filter((m) => aileVeSurum(m.id).aile === aile && m.gorunur && !m.emeklilik)
      .sort((a, b) => surumKarsilastir(aileVeSurum(b.id).surum, aileVeSurum(a.id).surum));
    aileler[aile] = uyeler.length ? { guncel: uyeler[0].id, digerleri: uyeler.slice(1).map((m) => m.id) } : null;
  }
  const katalog = {
    durum: "tamam",
    okundu: new Date().toISOString(),
    kaynak,
    aileler,
    emekliye_ayrilacaklar: modeller.filter((m) => m.emeklilik).map((m) => ({ id: m.id, tarih: m.emeklilik, yerine: m.yerine })),
    modeller,
  };
  veriKokuHazirla();
  atomikYaz(dosya, katalog);
  return { ...katalog, onbellekten: false };
}

/** Bir model ve düzeyin katalogla uyumunu denetler; engel değil, uyarı döner. */
export function modelDenetle(katalog, model, duzey) {
  const uyarilar = [];
  if (!katalog?.modeller?.length) return ["model kataloğu yok; `durum.mjs --katalog` ile okuyun"];
  const kayit = katalog.modeller.find((m) => m.id === model);
  const { aile } = aileVeSurum(model);
  const guncel = aile ? katalog.aileler?.[aile]?.guncel : null;
  if (!kayit) {
    uyarilar.push(`${model} katalogda yok${guncel ? `; ${aile} ailesinin güncel modeli ${guncel}` : ""}`);
    return uyarilar;
  }
  if (kayit.emeklilik) uyarilar.push(`${model} ${kayit.emeklilik.slice(0, 10)} tarihinde kullanımdan kalkıyor${kayit.yerine ? `; yerine ${kayit.yerine}` : ""}`);
  if (!kayit.gorunur) uyarilar.push(`${model} gizli bir model; kullanıcı istemedikçe seçilmez`);
  else if (guncel && guncel !== model) uyarilar.push(`${model} ailesinin güncel modeli değil; güncel model ${guncel}`);
  if (kayit.duzeyler?.length && !kayit.duzeyler.includes(duzey)) {
    uyarilar.push(`${model} "${duzey}" düzeyini desteklemiyor; desteklenenler: ${kayit.duzeyler.join(", ")}`);
  }
  return uyarilar;
}

// ---------------------------------------------------------------- görev metni taraması

// Sır kuralları: görülürse gönderim durur ve bu engel aşılmaz. Bulgular kural adı ve satır numarasıyla
// bildirilir; sırrın kendisi hiçbir çıktıya yazılmaz. `deger` adlı grup varsa gizleme yalnızca onu örter.
const SIR_KURALLARI = [
  { ad: "ozel_anahtar", re: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----/ },
  { ad: "aws_erisim_anahtari", re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { ad: "github_token", re: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b/ },
  { ad: "slack_token", re: /\bxox[abposr]-[A-Za-z0-9-]{10,}/ },
  { ad: "api_anahtari", re: /\bsk-(?:ant-|proj-|svcacct-)?[A-Za-z0-9_-]{20,}/ },
  { ad: "google_api_anahtari", re: /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/ },
  { ad: "jwt", re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/ },
  { ad: "bearer_token", re: /\bBearer\s+(?<deger>[A-Za-z0-9._~+/-]{20,}=*)/ },
  { ad: "azure_hesap_anahtari", re: /\bAccountKey=(?<deger>[A-Za-z0-9+/]{20,}={0,2})/ },
  {
    ad: "parolali_baglanti",
    re: /\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:(?<deger>[^\s@/]+)@[^\s/]+/i,
    haric: (e) => /^(?:[$<{[*%]|x+$|pass(?:word)?$|parola$|s[iı]fre$|şifre$)/i.test(e.groups.deger),
  },
  {
    ad: "baglanti_dizesi_parolasi",
    re: /\b(?:Password|Pwd)\s*=\s*(?<deger>[^;\s"']{3,})/i,
    kosul: (satir) => /\b(?:Server|Data Source|Host|Initial Catalog|Database|User ID|Uid)\s*=/i.test(satir),
    haric: (e) => /^[$<{[*%]/.test(e.groups.deger),
  },
  {
    ad: "parola_atamasi",
    re: /(?<![\p{L}\p{N}_])(?:password|passwd|pwd|parola|şifre|sifre|secret|api[_-]?key|apikey|access[_-]?token|auth[_-]?token|client[_-]?secret)["']?\s*[:=]\s*(?:(["'])(?<deger>[^"'\s]{6,})\1|(?<deger2>(?=[^\s"',;]*\d)(?=[^\s"',;]*[A-Za-z])[^\s"',;]{8,}))/iu,
    haric: (e) => /^[$<{[*%]|^(?:changeme|example|placeholder|your[_-]?\w*|xxx+)$/i.test(e.groups.deger ?? e.groups.deger2 ?? ""),
  },
];

const PLAKA_HARFLERI = "A-PR-VYZ"; // Türk plakalarında Q, W ve X kullanılmaz
const BIRIMLER = /^\d+\s?(?:KB|MB|GB|TB|PB|MS|NS|SN|DK|SA|PX|PT|EM|HZ|KHZ|MHZ|GHZ|DPI|FPS|RPM|KM|CM|MM|KG|MG|GR|LT|ML|TL|USD|EUR)\s?\d+$/;

const KISISEL_KURALLAR = [
  {
    ad: "e_posta",
    re: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    haric: (s) => /@(?:[a-z0-9-]+\.)*(?:example\.(?:com|org|net)|test|local|localhost|invalid)$/i.test(s)
      || /^(?:noreply|no-reply|user|test|ornek|örnek|kullanici)@/i.test(s),
  },
  { ad: "telefon", re: /(?<![\d+])(?:\+?90[\s-]?)?0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}(?!\d)/g },
  { ad: "tckn", re: /(?<!\d)[1-9]\d{10}(?!\d)/g, dogrula: tcknGecerli },
  { ad: "iban", re: /\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, dogrula: ibanGecerli },
  {
    ad: "plaka",
    re: new RegExp(`(?<![\\w])(?:0[1-9]|[1-7]\\d|8[01])\\s?[${PLAKA_HARFLERI}]{1,3}\\s?\\d{2,4}(?![\\w])`, "g"),
    haric: (s) => BIRIMLER.test(s),
  },
];

const IC_ADRES_KURALLARI = [
  {
    ad: "ozel_ip",
    re: /(?<![\d.])(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?![\d.])/g,
  },
  {
    ad: "ic_alan_adi",
    re: /\b[a-z][a-z0-9+.-]*:\/\/(?:[^\s/@]+@)?(?:[a-z0-9-]+\.)+(?:internal|intranet|corp|lan|local|private|intra|home\.arpa)(?![a-z0-9-])/gi,
  },
];

function tcknGecerli(metin) {
  if (!/^[1-9]\d{10}$/.test(metin)) return false;
  const d = [...metin].map(Number);
  const tekler = d[0] + d[2] + d[4] + d[6] + d[8];
  const ciftler = d[1] + d[3] + d[5] + d[7];
  if ((((tekler * 7 - ciftler) % 10) + 10) % 10 !== d[9]) return false;
  return d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
}

function ibanGecerli(metin) {
  const iban = metin.replace(/\s/g, "").toUpperCase();
  if (!/^TR\d{24}$/.test(iban)) return false;
  const duzenli = `${iban.slice(4)}${iban.slice(0, 4)}`.replace(/[A-Z]/g, (h) => String(h.charCodeAt(0) - 55));
  let kalan = 0;
  for (const rakam of duzenli) kalan = (kalan * 10 + Number(rakam)) % 97;
  return kalan === 1;
}

export function maskele(deger) {
  const metin = String(deger);
  if (metin.length <= 4) return "****";
  return `${metin.slice(0, 2)}${"*".repeat(Math.min(6, metin.length - 4))}${metin.slice(-2)}`;
}

const kuresel = (re) => new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`);

function sirEslesmeleri(kural, satir) {
  if (kural.kosul && !kural.kosul(satir)) return [];
  return [...satir.matchAll(kuresel(kural.re))].filter((e) => !(kural.haric && kural.haric(e)));
}

function icAlanKurali(icAlanlar) {
  if (!icAlanlar?.length) return null;
  const kacisli = icAlanlar.map((a) => a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  return { ad: "ic_alan_adi", re: new RegExp(`(?<![a-z0-9-])(?:[a-z0-9-]+\\.)*(?:${kacisli})(?![a-z0-9-])`, "gi") };
}

/**
 * Metni satır satır tarar. Üç tür bulgu döner: `sir` (gönderim durur, aşılamaz), `kisisel` ve
 * `ic_adres` (kullanıcı görüp onaylamadan gönderilmez). Sırlar için yalnızca kural ve satır,
 * diğerleri için maskeli bir örnek verilir.
 */
export function metniTara(metin, { icAlanlar = [] } = {}) {
  const bulgular = [];
  const icKurallar = [...IC_ADRES_KURALLARI, icAlanKurali(icAlanlar)].filter(Boolean);
  String(metin).split(/\r?\n/).forEach((satir, i) => {
    for (const kural of SIR_KURALLARI) {
      if (sirEslesmeleri(kural, satir).length) bulgular.push({ tur: "sir", kural: kural.ad, satir: i + 1 });
    }
    for (const [tur, kurallar] of [["kisisel", KISISEL_KURALLAR], ["ic_adres", icKurallar]]) {
      for (const kural of kurallar) {
        for (const eslesme of satir.matchAll(kural.re)) {
          const deger = eslesme[0];
          if (kural.haric?.(deger)) continue;
          if (kural.dogrula && !kural.dogrula(deger.replace(/[\s-]/g, ""))) continue;
          bulgular.push({ tur, kural: kural.ad, satir: i + 1, ornek: maskele(deger) });
        }
      }
    }
  });
  return bulgular;
}

/** Codex'ten gelen metindeki sırları örter (rapor ve hata çıktısı kullanıcıya böyle ulaşır). */
export function sirlariGizle(metin) {
  return String(metin).split("\n").map((satir) => {
    let sonuc = satir;
    for (const kural of SIR_KURALLARI) {
      if (kural.kosul && !kural.kosul(sonuc)) continue;
      sonuc = sonuc.replace(kuresel(kural.re), (...parcalar) => {
        const gruplar = parcalar.at(-1);
        const eslesme = parcalar[0];
        const sahte = { 0: eslesme, groups: typeof gruplar === "object" && gruplar ? gruplar : {} };
        if (kural.haric && kural.haric(sahte)) return eslesme;
        const deger = sahte.groups.deger ?? sahte.groups.deger2;
        return deger ? eslesme.replace(deger, "[gizlendi]") : "[gizlendi]";
      });
    }
    return sonuc;
  }).join("\n");
}

export function derinGizle(deger) {
  if (typeof deger === "string") return sirlariGizle(deger);
  if (Array.isArray(deger)) return deger.map(derinGizle);
  if (deger && typeof deger === "object") {
    return Object.fromEntries(Object.entries(deger).map(([k, v]) => [k, derinGizle(v)]));
  }
  return deger;
}

/** Amacı sır saklamak olan dosya mı? (.env*, anahtarlar, sertifikalar, kimlik dosyaları) */
export function gizliDosyaMi(yol) {
  const metin = String(yol);
  const ad = basename(metin).toLowerCase();
  if (/^\.env(\..+)?$/.test(ad)) return !/^\.env\.(example|sample|template|dist)$/.test(ad);
  if (/^id_(rsa|dsa|ecdsa|ed25519)$/.test(ad)) return true;
  if (/\.(pem|key|p12|pfx|jks|keystore|ppk|kdbx|mobileprovision)$/.test(ad)) return true;
  if (/^(credentials|client_secret|service[-_]?account|secrets?)([-_.][^/]*)?\.(json|ya?ml|toml|ini|txt|plist)$/.test(ad)) return true;
  if ([".netrc", ".npmrc", ".pypirc", ".git-credentials", "auth.json", "usersecrets.json"].includes(ad)) return true;
  return /(^|[\\/])\.(ssh|aws|gnupg)([\\/]|$)/.test(metin) || /(^|[\\/])\.codex[\\/]auth/.test(metin);
}

// Aramadan çıkarma erişim değildir: rg -g '!.env', git ':!.env', grep --exclude=.env, find ! -name .env.
// Codex, gizli dosya kuralına uymak için bu biçimleri kendiliğinden kullanır; işaretlenirlerse yanlış alarm olur.
const HARIC_TUTAN_BAYRAKLAR = new Set(["--exclude", "--exclude-dir", "--ignore"]);
const AD_YUKLEMLERI = new Set(["-name", "-iname", "-path", "-ipath", "-wholename", "-iwholename"]);

function komutParcalari(metin) {
  const parcalar = String(metin)
    .replace(/:\([^)]*exclude[^)]*\)[^\s"'`;|&<>]*/g, " ")
    .split(/[\s"'`;|&<>()=,]+/)
    .filter(Boolean);
  const adaylar = [];
  for (let i = 0; i < parcalar.length; i++) {
    const p = parcalar[i];
    if (HARIC_TUTAN_BAYRAKLAR.has(p)) { i++; continue; }
    if ((p === "!" || p === "-not") && AD_YUKLEMLERI.has(parcalar[i + 1])) { i += 2; continue; }
    if (/^(?:!|:!|:\^)./.test(p)) continue;
    adaylar.push(p);
  }
  return adaylar;
}

/** Bir Codex olayındaki komut ve dosya yollarında gizli dosya geçiyor mu? Yalnızca dosya adlarını döner. */
export function olaydakiGizliDosyalar(olay) {
  const oge = olay?.item;
  if (!oge) return [];
  const adaylar = [];
  if (typeof oge.command === "string") adaylar.push(...komutParcalari(oge.command));
  if (Array.isArray(oge.command)) adaylar.push(...komutParcalari(oge.command.join(" ")));
  for (const degisiklik of oge.changes ?? []) if (degisiklik?.path) adaylar.push(degisiklik.path);
  if (typeof oge.path === "string") adaylar.push(oge.path);
  return [...new Set(adaylar.filter((a) => a && gizliDosyaMi(a)).map((a) => basename(a)))];
}

// ---------------------------------------------------------------- dikkat edilecek komutlar

const KABUKLAR = new Set(["sh", "bash", "zsh", "dash", "ksh"]);
const ONEKLER = new Set(["env", "command", "exec", "time", "nohup", "xargs", "timeout", "caffeinate"]);
const GIT_YAZMA = new Set(["commit", "push", "pull", "merge", "rebase", "reset", "stash", "cherry-pick", "revert", "am"]);
const BULUT_VE_VERITABANI = new Set([
  "kubectl", "helm", "terraform", "pulumi", "aws", "gcloud", "gsutil", "az", "doctl", "heroku", "flyctl",
  "psql", "mysql", "sqlcmd", "mongosh", "mongo", "redis-cli", "bq", "cqlsh",
]);
const SIR_YONETICILERI = new Set(["op", "bw", "pass", "gopass", "lpass", "vault"]);
const PAKET_YONETICILERI = new Set(["brew", "apt", "apt-get", "yum", "dnf", "port", "snap"]);
const PAKET_DEGISTIREN = new Set(["install", "uninstall", "remove", "reinstall", "upgrade", "purge", "autoremove", "tap", "untap", "link", "unlink"]);
// Komut adı → sistemi değiştiren argüman kalıbı (herhangi bir argüman uyarsa işaretlenir).
const SISTEM_KOMUTLARI = new Map([
  ["defaults", /^(?:write|delete|import|rename)$/],
  ["launchctl", /^(?:load|unload|bootstrap|bootout|enable|disable|kickstart|submit|remove|kill)$/],
  ["xcode-select", /^(?:-s|--switch|-r|--reset|--install)$/],
  ["softwareupdate", /^(?:-i|--install|-a|--all|--install-rosetta)$/],
  ["networksetup", /^-set/],
  ["systemsetup", /^-set/],
  ["scutil", /^--set$/],
  ["pmset", /^-(?!g$)/],
  ["chsh", /./],
  ["crontab", /^(?!-l$)/],
  ["dscl", /^-(?:create|delete|append|passwd|change)$/],
  ["spctl", /^--(?:master-disable|global-disable|add|enable|disable)$/],
  ["csrutil", /^(?:disable|enable|clear|authenticated-root)$/],
  ["tccutil", /^reset$/],
  ["diskutil", /^(?:erase|partition|reformat|zerodisk|randomdisk|secureerase)/i],
]);

/**
 * Bir kabuk komutunu parçalara (`;`, `&&`, `|`, alt kabuk) ve kelimelere ayırır. Tırnakları ve kaçış
 * karakterlerini çözer; here-doc gövdelerini atlar. Tam bir kabuk ayrıştırıcısı değildir.
 */
function kelimelereAyir(metin) {
  const parcalar = [];
  const bekleyenHeredoclar = [];
  let kelimeler = [];
  let kelime = null;
  let tirnak = null;
  const kelimeBitir = () => {
    if (kelime !== null) kelimeler.push(kelime);
    kelime = null;
  };
  const parcaBitir = () => {
    kelimeBitir();
    if (kelimeler.length) parcalar.push(kelimeler);
    kelimeler = [];
  };
  for (let i = 0; i < metin.length; i += 1) {
    const h = metin[i];
    if (tirnak === "'") {
      if (h === "'") tirnak = null;
      else kelime += h;
    } else if (tirnak === '"') {
      if (h === '"') tirnak = null;
      else if (h === "\\" && '"\\$`'.includes(metin[i + 1] ?? "")) kelime += metin[++i];
      else kelime += h;
    } else if (h === "'" || h === '"') {
      tirnak = h;
      kelime ??= "";
    } else if (h === "\\" && i + 1 < metin.length) {
      kelime = (kelime ?? "") + metin[++i];
    } else if (metin.startsWith("<<", i) && metin[i + 2] !== "<") {
      let j = i + 2;
      if (metin[j] === "-") j += 1;
      while (metin[j] === " " || metin[j] === "\t") j += 1;
      let son = "";
      if (metin[j] === "'" || metin[j] === '"') {
        const kapanis = metin.indexOf(metin[j], j + 1);
        son = metin.slice(j + 1, kapanis < 0 ? metin.length : kapanis);
        j = kapanis < 0 ? metin.length : kapanis + 1;
      } else {
        while (j < metin.length && !/[\s;&|()<>]/.test(metin[j])) son += metin[j++];
      }
      if (son) bekleyenHeredoclar.push(son);
      kelimeBitir();
      i = j - 1;
    } else if (h === "\n") {
      parcaBitir();
      while (bekleyenHeredoclar.length) {
        const son = bekleyenHeredoclar.shift();
        while (i < metin.length) {
          const satirSonu = metin.indexOf("\n", i + 1);
          const satir = metin.slice(i + 1, satirSonu < 0 ? metin.length : satirSonu);
          i = satirSonu < 0 ? metin.length : satirSonu;
          if (satir.trim() === son) break;
        }
      }
    } else if (";&|()`".includes(h)) {
      parcaBitir();
    } else if (/\s/.test(h)) {
      kelimeBitir();
    } else {
      kelime = (kelime ?? "") + h;
    }
  }
  parcaBitir();
  return parcalar;
}

function gitYaziyorMu(arg) {
  let i = 0;
  while (i < arg.length && arg[i].startsWith("-")) i += ["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(arg[i]) ? 2 : 1;
  const alt = arg[i];
  const geri = arg.slice(i + 1);
  if (alt === "stash") return !["list", "show"].includes(geri[0]);
  if (GIT_YAZMA.has(alt)) return true;
  if (alt === "branch") {
    if (geri.some((a) => /^(?:-[dDmMcCfu]|--delete|--move|--copy|--force|--set-upstream-to=.*|--unset-upstream)$/.test(a))) return true;
    if (geri.some((a) => /^(?:-l|--list|-a|--all|-r|--remotes|--contains|--no-contains|--merged|--no-merged|--points-at|--show-current)$/.test(a))) return false;
    return geri.some((a) => !a.startsWith("-"));
  }
  if (alt === "tag") {
    if (geri.some((a) => /^(?:-l|--list|--contains|--no-contains|--merged|--no-merged|--points-at)$/.test(a))) return false;
    return geri.some((a) => !/^(?:-n\d*|--sort=.*|--format=.*|--column.*)$/.test(a));
  }
  if (alt === "checkout") return geri.some((a) => /^(?:-[bB]|--orphan)$/.test(a));
  if (alt === "switch") return geri.some((a) => /^(?:-[cC]|--create|--force-create|--orphan)$/.test(a));
  return false;
}

function ghYaziyorMu(arg) {
  const [grup, alt] = arg.filter((a) => !a.startsWith("-"));
  if (grup === "api") {
    for (let i = 0; i < arg.length; i += 1) {
      const a = arg[i];
      if (/^(?:-f|-F|--field|--raw-field|--input)$/.test(a) || /^--(?:raw-)?field=/.test(a)) return true;
      const yontem = /^(?:-X|--method)$/.test(a) ? arg[i + 1] : a.match(/^(?:-X|--method=)(.+)$/)?.[1];
      if (yontem && !/^get$/i.test(yontem)) return true;
    }
    return false;
  }
  return ["pr", "issue", "release", "repo", "gist", "workflow", "run", "secret", "variable", "label"].includes(grup)
    && /^(?:create|merge|close|reopen|comment|review|edit|delete|upload|ready|fork|archive|rename|set|enable|disable|rerun|cancel|transfer|lock|unlock|sync|develop)$/.test(alt ?? "");
}

function yayinMi(ad, arg, alt) {
  if (["npm", "yarn", "pnpm", "bun"].includes(ad)) return ["publish", "unpublish", "deprecate"].includes(alt);
  if (["cargo", "gem", "poetry", "flit", "hatch"].includes(ad)) return alt === "publish" || alt === "push";
  if (ad === "twine") return alt === "upload";
  if (ad === "pod") return alt === "trunk" && arg.includes("push");
  if (ad === "docker" || ad === "podman") return alt === "push";
  if (ad === "dotnet") return alt === "nuget" && arg.includes("push");
  if (ad === "fastlane") return /^(?:deliver|pilot|supply|release|beta|appstore|testflight|deploy|upload_to_\w+)$/.test(alt ?? "");
  if (ad === "xcrun") return alt === "altool" || (alt === "notarytool" && arg.includes("submit"));
  if (ad === "firebase") return /^(?:deploy|appdistribution:distribute|hosting:channel:deploy)$/.test(alt ?? "");
  if (ad === "vercel") return !alt || alt === "deploy" || arg.includes("--prod");
  if (ad === "netlify") return alt === "deploy";
  if (ad === "gh") return ghYaziyorMu(arg);
  return false;
}

function veriGonderiyorMu(ad, arg) {
  if (["ssh", "scp", "sftp"].includes(ad)) return true;
  if (ad === "rsync") return arg.some((a) => a.startsWith("rsync://") || /^(?:[\w.-]+@)?[\w.-]+:/.test(a));
  if (ad !== "curl" && ad !== "wget") return false;
  for (let i = 0; i < arg.length; i += 1) {
    const a = arg[i];
    if (ad === "curl") {
      if (/^(?:-d|--data|--data-raw|--data-binary|--data-urlencode|--json|-F|--form|--form-string|-T|--upload-file)$/.test(a)) return true;
      if (/^--(?:data(?:-raw|-binary|-urlencode)?|json|form(?:-string)?|upload-file)=/.test(a) || /^-[dFT]./.test(a)) return true;
    } else if (/^--(?:post-data|post-file|body-data|body-file)(?:=|$)/.test(a)) return true;
    const yontem = /^(?:-X|--request|--method)$/.test(a) ? arg[i + 1] : a.match(/^(?:-X|--request=|--method=)(.+)$/)?.[1];
    if (yontem && /^(?:post|put|patch|delete)$/i.test(yontem)) return true;
  }
  return false;
}

function sistemiDegistiriyorMu(ad, arg, alt) {
  if (PAKET_YONETICILERI.has(ad)) return PAKET_DEGISTIREN.has(alt);
  if (["npm", "pnpm", "bun"].includes(ad)) {
    return ["i", "install", "add", "uninstall", "remove", "rm", "un", "update", "up"].includes(alt) && arg.some((a) => a === "-g" || a === "--global");
  }
  if (ad === "yarn") return alt === "global";
  if (ad === "pip" || ad === "pip3") return ["install", "uninstall"].includes(alt) && arg.some((a) => a === "--user" || a === "--break-system-packages");
  if (ad === "pipx" || ad === "gem") return ["install", "uninstall", "reinstall", "upgrade"].includes(alt);
  const desen = SISTEM_KOMUTLARI.get(ad);
  return Boolean(desen) && arg.some((a) => desen.test(a));
}

function komutunTurleri(kelimeler, turler, derinlik) {
  let i = 0;
  while (i < kelimeler.length) {
    const ad = basename(kelimeler[i]);
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(kelimeler[i])) {
      i += 1;
    } else if (ad === "sudo" || ad === "doas") {
      turler.add("sistem_degisikligi");
      i += 1;
      while (kelimeler[i]?.startsWith("-")) i += 1;
    } else if (ONEKLER.has(ad)) {
      i += 1;
      while (kelimeler[i]?.startsWith("-") || (ad === "timeout" && /^\d/.test(kelimeler[i] ?? ""))) i += 1;
    } else break;
  }
  const [ilk, ...arg] = kelimeler.slice(i);
  if (!ilk) return;
  const ad = basename(ilk);
  if (KABUKLAR.has(ad)) {
    const c = arg.findIndex((a) => /^-[a-z]*c[a-z]*$/i.test(a));
    if (c >= 0 && arg[c + 1] !== undefined && derinlik < 3) {
      for (const parca of kelimelereAyir(arg[c + 1])) komutunTurleri(parca, turler, derinlik + 1);
    }
    return;
  }
  const alt = arg.find((a) => !a.startsWith("-"));
  if (ad === "git" && gitYaziyorMu(arg)) turler.add("git_yazma");
  else if (yayinMi(ad, arg, alt)) turler.add("yayin");
  else if (veriGonderiyorMu(ad, arg)) turler.add("uzak_erisim");
  else if (BULUT_VE_VERITABANI.has(ad)) turler.add("bulut_veritabani");
  else if (SIR_YONETICILERI.has(ad) || (ad === "security" && /password|keychain|certificate|identity|export|import|unlock/i.test(alt ?? ""))
    || (ad === "fastlane" && alt === "match")) turler.add("gizli_bilgi");
  else if (sistemiDegistiriyorMu(ad, arg, alt)) turler.add("sistem_degisikligi");
}

/**
 * Codex'in çalıştırdığı bir komutta dikkat edilecek işlem türleri: git_yazma, yayin, uzak_erisim,
 * bulut_veritabani, sistem_degisikligi, gizli_bilgi. Komutu engellemez; denetimde kullanıcıya listelenir.
 * Kabuk sarmalayıcısını (`/bin/zsh -lc '…'`) açar ve yalnızca komut konumundaki kelimelere bakar; bu
 * yüzden arama kalıplarındaki ya da here-doc içindeki metinler (`rg "git push"`) sayılmaz.
 */
export function riskliKomutTurleri(komut) {
  const turler = new Set();
  const parcalar = Array.isArray(komut) ? [komut.map(String)] : kelimelereAyir(String(komut ?? ""));
  for (const parca of parcalar) komutunTurleri(parca, turler, 0);
  return [...turler];
}

// ---------------------------------------------------------------- iş kaydı

export function isIdUret() {
  const z = new Date();
  const iki = (n) => String(n).padStart(2, "0");
  const tarih = `${z.getFullYear()}${iki(z.getMonth() + 1)}${iki(z.getDate())}`;
  const saat = `${iki(z.getHours())}${iki(z.getMinutes())}${iki(z.getSeconds())}`;
  return `${tarih}-${saat}-${randomBytes(2).toString("hex")}`;
}

export function isKlasoru(id) {
  if (!IS_ID.test(String(id ?? ""))) throw new KullanimHatasi(`geçersiz iş kimliği: ${id}`);
  return join(VERI_KOK, "isler", id);
}

export function isKaydiOku(id) {
  const klasor = isKlasoru(id);
  const meta = jsonOku(join(klasor, "is.json"));
  if (!meta) throw new KullanimHatasi(`iş bulunamadı: ${id} (önce relay.mjs hazirla)`);
  return { klasor, meta };
}

export function isKaydiYaz(meta) {
  atomikYaz(join(isKlasoru(meta.is), "is.json"), meta);
}

export function calismaKlasoru(meta) {
  return meta.yer === "cikti" ? meta.cikti : meta.cd;
}

export function surecCanli(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (hata) {
    return hata.code === "EPERM";
  }
}

export function isCalisiyorMu(meta) {
  return Boolean(meta?.calisan_pid) && surecCanli(meta.calisan_pid);
}

/** Saklama süresini aşan iş klasörlerini siler; çalışan işe ve verilen işe dokunmaz. */
export function eskiIsleriTemizle(gun, haric = null) {
  const kok = join(VERI_KOK, "isler");
  if (!existsSync(kok)) return [];
  const sinir = Date.now() - gun * 86_400_000;
  const silinenler = [];
  for (const ad of readdirSync(kok)) {
    if (!IS_ID.test(ad) || ad === haric) continue;
    const yol = join(kok, ad);
    try {
      if (statSync(yol).mtimeMs >= sinir) continue;
      if (isCalisiyorMu(jsonOku(join(yol, "is.json")))) continue;
      rmSync(yol, { recursive: true, force: true });
      silinenler.push(ad);
    } catch { /* bir sonraki çalıştırmada yeniden denenir */ }
  }
  return silinenler;
}

// ---------------------------------------------------------------- proje kilidi

function kilitYolu(kok) {
  return join(VERI_KOK, "kilitler", `${createHash("sha256").update(kok).digest("hex").slice(0, 16)}.json`);
}

/** Bir projede aynı anda tek yazma işi çalışsın. Sahibi ölmüş kilit bayat sayılır ve devralınır. */
export function kilitAl(kok, isId, pid = process.pid) {
  veriKokuHazirla();
  mkdirSync(join(VERI_KOK, "kilitler"), { recursive: true });
  const yol = kilitYolu(kok);
  const icerik = JSON.stringify({ is: isId, pid, kok, zaman: new Date().toISOString() }, null, 2);
  for (let deneme = 0; deneme < 2; deneme += 1) {
    try {
      writeFileSync(yol, icerik, { flag: "wx" });
      return { alindi: true };
    } catch (hata) {
      if (hata.code !== "EEXIST") throw hata;
      const mevcut = jsonOku(yol);
      if (mevcut && surecCanli(mevcut.pid)) return { alindi: false, mevcut };
      try { unlinkSync(yol); } catch { /* başka bir süreç almış olabilir */ }
    }
  }
  return { alindi: false, mevcut: jsonOku(yol) };
}

export function kilitBirak(kok, isId) {
  const yol = kilitYolu(kok);
  const mevcut = jsonOku(yol);
  if (mevcut && mevcut.is === isId) {
    try { unlinkSync(yol); } catch { /* zaten silinmiş */ }
  }
}

export function kilitDurumu(kok) {
  const mevcut = jsonOku(kilitYolu(kok));
  return mevcut && surecCanli(mevcut.pid) ? mevcut : null;
}

// ---------------------------------------------------------------- geçmiş

/** Geçmişe yalnızca özet bilgi yazılır: görev metni, dosya içeriği ve kişisel veri tutulmaz. */
export function gecmiseEkle(kayit) {
  veriKokuHazirla();
  appendFileSync(join(VERI_KOK, "gecmis.jsonl"), `${JSON.stringify({ zaman: new Date().toISOString(), ...kayit })}\n`, "utf8");
}

export function gecmisiOku() {
  const yol = join(VERI_KOK, "gecmis.jsonl");
  if (!existsSync(yol)) return [];
  return readFileSync(yol, "utf8").split("\n").filter(Boolean).map((satir) => {
    try { return JSON.parse(satir); } catch { return null; }
  }).filter(Boolean);
}

// ---------------------------------------------------------------- git, dosyalar ve desenler

/**
 * git'i kullanıcının hook'ları ve isteğe bağlı kilitleri olmadan çalıştırır. `ortam` ek ortam
 * değişkenleridir (ör. GIT_LITERAL_PATHSPECS).
 */
export function git(cwd, args, { girdi, kabul = [0], ortam = {} } = {}) {
  const sonuc = spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.quotepath=off", ...args], {
    cwd,
    input: girdi,
    encoding: "utf8",
    maxBuffer: 512 * 1024 * 1024,
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_OPTIONAL_LOCKS: "0", ...ortam },
  });
  if (sonuc.error) throw sonuc.error;
  if (!kabul.includes(sonuc.status)) {
    const mesaj = (sonuc.stderr || "").trim().split("\n").slice(-3).join(" | ");
    const komut = args.find((a) => !a.startsWith("-") && !a.includes("=")) ?? "";
    throw new Error(`git ${komut} başarısız (${sonuc.status}): ${mesaj}`);
  }
  return sonuc.stdout;
}

export function gitKoku(dizin) {
  try {
    return git(dizin, ["rev-parse", "--show-toplevel"]).trim() || null;
  } catch {
    return null;
  }
}

export function icindeMi(ust, alt) {
  const fark = relative(ust, alt);
  return fark === "" || (fark !== ".." && !fark.startsWith(`..${sep}`) && !isAbsolute(fark));
}

export function dosyaOzeti(yol) {
  return createHash("sha256").update(readFileSync(yol)).digest("hex");
}

export function metinOzeti(metin) {
  return createHash("sha256").update(metin).digest("hex");
}

// Dosya listesinde, kayıtta ve taramada içine girilmeyen, yeniden üretilebilen klasörler.
export const ATLANAN_KLASORLER = new Set([
  ".git", ".hg", ".svn", "node_modules", ".venv", "venv", "__pycache__", ".build", "DerivedData", "Pods",
  ".gradle", ".next", ".nuxt", ".cache", ".tox", ".mypy_cache", ".pytest_cache", ".terraform",
]);

/** Klasörü gezer; yollar "/" ayraçlı ve köke göredir. Sembolik bağların içine girmez. */
export function* dosyalariGez(kok, { enFazla = 50_000 } = {}) {
  const yigin = [""];
  let sayi = 0;
  while (yigin.length) {
    const goreli = yigin.pop();
    let girdiler;
    try {
      girdiler = readdirSync(goreli ? join(kok, goreli) : kok, { withFileTypes: true });
    } catch {
      continue;
    }
    girdiler.sort((a, b) => a.name.localeCompare(b.name));
    for (const g of girdiler) {
      const yol = goreli ? `${goreli}/${g.name}` : g.name;
      if (g.isDirectory()) {
        if (ATLANAN_KLASORLER.has(g.name)) yield { yol, tur: "atlanan_klasor" };
        else yigin.push(yol);
      } else if (g.isFile() || g.isSymbolicLink()) {
        sayi += 1;
        if (sayi > enFazla) {
          yield { yol, tur: "sinir" };
          return;
        }
        yield { yol, tur: g.isFile() ? "dosya" : "bag" };
      }
    }
  }
}

/** Kapsam deseni: "src/" ya da "src" klasör ve altı, "*.swift" her derinlikte, "**" klasörler arası. */
export function desenRe(desen) {
  let d = String(desen).trim().replace(/^\.\//, "");
  if (d.endsWith("/")) d = d.slice(0, -1);
  let re = "";
  for (let i = 0; i < d.length; i += 1) {
    const c = d[i];
    if (c === "*") {
      if (d[i + 1] === "*") {
        i += 1;
        if (d[i + 1] === "/") {
          i += 1;
          re += "(?:.*/)?";
        } else re += ".*";
      } else re += "[^/]*";
    } else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  const tabanAdi = !d.includes("/");
  return new RegExp(`^${tabanAdi ? "(?:.*/)?" : ""}${re}(?:/.*)?$`);
}

export function desenEslesir(desenler, yol) {
  return desenler.some((d) => desenRe(d).test(yol));
}

/** Bir klasördeki gizli dosya adlarını bulur; içerik okunmaz. */
export function gizliDosyalariBul(kok, { enFazla = 20_000 } = {}) {
  const bulunanlar = [];
  for (const g of dosyalariGez(kok, { enFazla })) {
    if (g.tur === "dosya" && gizliDosyaMi(g.yol)) bulunanlar.push(g.yol);
  }
  return bulunanlar;
}
