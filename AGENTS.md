# codex-agent-skill: ajanlar için notlar

Bu depo, OpenAI Codex'i Claude Code içinde alt ajan, yardımcı ve danışman olarak kullanan `codex-agent` skill'ini ve onun belgelerini, testlerini taşır. Kullanıcıya yönelik anlatım [README.md](README.md)'de (İngilizce) ve [README.tr.md](README.tr.md)'de (Türkçe), kararlar [docs/kararlar.md](docs/kararlar.md)'de.

## Yapı

- `codex-agent/`: kurulacak skill. Kullanıcının makinesine yalnızca bu klasör kopyalanır.
  - `SKILL.md`: Claude'un talimatları.
  - `references/`: ayrıntılı talimatlar ve rapor şeması.
  - `scripts/`: Node script'leri. `relay.mjs`, `durum.mjs` ve `anlik.mjs` komut satırından çalışır; `ortak.mjs` ortak yardımcıları taşır.
  - `NOTICE.md`: atıflar ve lisanslar.
- `tests/`: sahte Codex (`sahte-codex.mjs`), test yardımcıları ve testler.
- `evals/`: tetikleme örnekleri ve senaryo listesi. Çalıştırılmaları kullanıcının kararıdır.
- `docs/`: kararlar, çalışma mantığı, örnekler, test planı.

## Kurallar

- **Dil.** Belgeler, kullanıcıya dönük metinler ve kod tanımlayıcıları Türkçedir; mevcut adlandırmaya uy. Codex'in, git'in ve Node'un kendi adları (komutlar, bayraklar, alan adları) olduğu gibi kalır. İstisna: `README.md` İngilizcedir, Türkçesi `README.tr.md`'dir. İkisi aynı değişiklikte güncellenir ve aynı bölümleri taşır.
- **Bağımlılık yok.** Script'ler yalnızca Node 18+ yerleşik modüllerini kullanır. `package.json`'a bağımlılık ekleme.
- **Çıktı biçimi.** Script'ler JSON yazar. Kullanım hatası çıkış kodu 2 ile `{"hata": …}` döner. relay'in çıkış kodları SKILL.md'de; değiştirirsen her yerde güncelle.
- **Test.** Davranış değiştiren her değişiklik `npm test` ile doğrulanır ve yeni davranış için test eklenir. Testler yalnızca sahte Codex kullanır; testten gerçek Codex'e ya da ağa gidilmez.
- **Sahte sırlar.** Testlerdeki sahte token ve anahtarlar çalışma anında birleştirilerek üretilir (ör. `` `gh${"p_"}…` ``). Böylece sır tarayıcıları depoyu işaretlemez; dosyaya hazır sır kalıbı yazma.
- **Birlikte güncelle.** Script davranışı değişirse SKILL.md, ilgili `references/` dosyası ve `docs/` aynı değişiklikte güncellenir. SKILL.md 500 satırın altında kalır. `description` yaklaşık 400 karakteri geçmez.
- **Atıf.** `relay.mjs` MIT lisanslı codex-delegate'ten uyarlanmıştır. Dosya başındaki atıf bloğunu ve `NOTICE.md`'yi koru; alınan ya da değişen parçalar değişirse ikisini de güncelle.

## Güvenlik ve gizlilik

- Gerçek Codex çalıştırmak (`codex exec`) kota harcar ve metin gönderir. Kullanıcının o çalıştırma için açık izni olmadan yapma. Kota ve katalog okumak (`durum.mjs`) serbesttir; kotadan harcamaz.
- Codex'in kimlik dosyalarını (`~/.codex/auth.json`) ve ayar değerlerini okuma. Çıktılarda e-posta ve hesap kimliği gösterme.
- Limit sıfırlama hakkını ya da ücretli yolları kullanan hiçbir çağrı ekleme.
- `.env*` (şablonlar hariç), anahtar ve sertifika dosyalarını okuma.
- Depo yayımlanmaya hazır kalır:
  - kişisel veri, yerel mutlak yol, kişiye ya da kuruma özel ad, kullanıcının bağlantı ya da eklenti listesi girmez;
  - örneklerde genel adlar kullan.
- Commit, push ve PR yalnızca kullanıcı isteyince yapılır.

## Yararlı komutlar

```bash
npm test
node codex-agent/scripts/durum.mjs --kontrol
node codex-agent/scripts/relay.mjs --help
```

Test için iki ortam değişkeni: `CODEX_AGENT_HOME` veri klasörünü, `CODEX_AGENT_CODEX_BIN` çalıştırılacak Codex'i değiştirir.
