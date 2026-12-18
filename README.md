# codex-agent

**İşi Codex'e devret, Claude denetlesin.**

codex-agent, OpenAI'ın Codex CLI'ını Claude Code içinde yardımcı olarak kullanan bir skill. Toplu değişiklik, araştırma ya da ikinci görüş gereken işlerde Claude işi tarif eder, Codex arka planda yapar, Claude sonucu kontrol edip sana getirir. Codex'e hiçbir iş, sen onay kartında **Gönder** demeden gitmez.

> v0.1.0, deneme sürümü · Skill Türkçe konuşur · macOS'ta denendi · MIT lisansı

## Özet

| | Codex ne yapar | Örnek istek |
|---|---|---|
| **Yaptır** | Kod, test ve doküman yazar, veri dönüştürür, toplu angaryayı üstlenir | "Sources'taki eski log çağrılarını yenisine çevir" |
| **Araştır** | Kamuya açık bir konuyu kaynak göstererek araştırır | "Swift'te büyük JSON'u hızlı ayrıştırmanın yolları" |
| **Danış** | Plan, kod, metin ya da karar için bağımsız ikinci görüş verir | "Bu cache tasarımında sorun görüyor musun?" |

Komut ezberlemen gerekmez: "bunu Codex'e yaptır" ya da "Codex'e danışalım" demen yeter. Claude uygun bir iş görürse Codex'i kendisi de önerir.

## Nasıl akar

```mermaid
flowchart TD
    A[İstek ya da öneri] --> B[Onay kartı]
    B -->|Gönder| C[Codex çalışır]
    C --> D[Claude denetler]
    D -->|eksik varsa| C
    D --> E[Sonuç kartı]
```

1. **İstek ya da öneri.** Sen istersin ya da Claude uygun bir iş görüp önerir.
2. **Hazırlık.** Claude görevi yazar; modeli, düşünme düzeyini (low, medium, high) ve Codex'in nereye yazabileceğini seçer. Metni sır ve kişisel veri için tarar.
3. **Onay kartı.** Neyin, hangi modelle, nereye gideceğini ve kotayı görürsün. **Gönder** demeden iş başlamaz.
4. **Çalışma.** Codex arka planda çalışır, sen Claude'la devam edersin.
5. **Denetim.** Claude sonucu kontrol eder. Eksik varsa Codex'e en fazla iki kez düzelttirir: onayladığın kapsamda kalıyorsa bir cümleyle haber verir, dışına çıkacaksa yeni kart gösterir.
6. **Sonuç kartı.** Neyin yapıldığını ve neyin doğrulandığını görürsün. Tutarsın, düzelttirirsin ya da geri alırsın.

## Faydaları

- **Claude'un bağlamı dolmaz.** Çok dosya okuyan ya da yazan işi Codex yapar; Claude yalnızca raporu ve kanıtları okur.
- **Angarya ucuz modele gider.** Tekrarlı işi hafif bir model yapar, Claude asıl işe odaklanır.
- **İkinci göz.** Farklı bir model ailesi, Claude'un kaçırdığını yakalayabilir.
- **Beklemezsin.** Codex arka planda çalışırken sen Claude'la devam edersin.
- **Son söz sende.** Değişiklikleri tutmak, düzelttirmek ya da geri almak senin kararın.

### Doğrudan Codex'ten farkı

Claude, Codex'i skill olmadan da çalıştırabilir; kısa, tek seferlik bir soru için bu yeter. Fark, Codex dosyalarına dokunduğunda ve bunu her gün yaptığında ortaya çıkar:

| | Claude'a "Codex'le şunu yap" demek | codex-agent ile |
|---|---|---|
| **Codex'e giden metin** | Görmeden gidebilir | Kartta tamamını görürsün; sen Gönder demeden iş başlamaz |
| **Sır ve kişisel veri** | Kontrol edilmez | Gönderimden önce taranır; sır varsa iş gitmez |
| **Codex ayarların** | Kişisel ayarların ve eklentilerin devrededir | Kişisel ayarların devre dışı kalır, token'lar ortamdan ayıklanır |
| **Kota** | Bitince öğrenirsin | Her işten önce ve sonra görürsün; %90'da iş gönderilmez |
| **Dosyaların** | Codex'in değişiklikleri seninkilerle karışır | Yalnızca Codex'inkiler gösterilir; onayla geri alınır |
| **Sonuç** | Codex'in dediğine güvenirsin | Claude doğrular ve neyi doğruladığını yazar |

## Claude kendisi önerir

Her seferinde `/codex-agent` yazman gerekmez. Claude şu durumlardan birini görürse Codex'i kendisi önerir:

- 10 ve daha fazla dosyada tekrarlı değişiklik
- uzun, çok kaynaklı bir web araştırması
- büyük ya da riskli bir değişikliğe bağımsız ikinci göz
- kararsız kaldığın bir tasarım kararı
- büyük bir log ya da geniş bir kod tabanında arama
- ana işten bağımsız, paralel yürüyebilecek bir yan iş

Claude'un yaklaşık 10 dakikada bitireceği küçük işlerde ve kota %90'ı geçtiyse önermez. Aynı iş için bir kez sorar; "bu oturumda Codex önerme" dersen susar.

## Gördüğün kartlar: bir iş baştan sona

**1. Sen yazarsın:**

> Sources altında eski `Logger.log(` çağrıları var, hepsini `AppLog.info(` yapalım. Ben bu arada giriş ekranına devam edeceğim.

**2. Claude dosyaları sayar ve önerir:**

> Bunu Codex'e verebilirim: yaptır · gpt-6-luna · low · proje klasörü · denetim: hafif. Neden: 42 dosyada aynı mekanik değişiklik; sen giriş ekranına devam ederken arka planda yürür. Kota: 5 saatlik %12 · haftalık %30.
>
> **[Evet, hazırla]** **[Hayır, sen yap]**

**3. Onay kartı.** Codex'e gidecek metnin tamamı **Gönder** seçeneğinin önizlemesinde durur.

```text
Codex'e gidecek iş: Logger.log çağrılarını AppLog.info'ya çevir
Fiil: yaptır · Model: gpt-6-luna · low · Yer: proje klasörü
Değiştirebileceği: Sources/ · klasör: ~/…/App
Geri alma: kayıt yok · yeni dosyalar silinir, iş öncesinde temiz olan dosyalar git ile geri döner
İnternet: kapalı · Web araması: kapalı
Denetim: hafif (dosya sayısı, derleme ve 5 örnek dosya)
Kota: 5 saatlik %12 · haftalık %30
[Gönder] [Ayarları değiştir] [Vazgeç]
```

**4. Codex arka planda çalışır.** Claude iş kimliğini ve üst süreyi söyler, sen giriş ekranıyla devam edersin.

**5. Sonuç kartı.** Claude sonucu denetler ve kapsam dışına taşan değişikliği yakalar:

```text
Codex bitirdi (6 dakika, düzeltme turu yok) · 43 dosya değişti
Codex yaptı · Claude doğruladı: 42 dosyada 0 eski çağrı kaldı, derleme geçti, 5 örnek dosya doğru
Dikkat: README.md kapsam dışında değişmiş (örnek kodu güncellenmiş)
Kota: 5 saatlik %12 → %14
[Değişiklikleri tut] [Codex'e düzelttir] [Geri al]
```

**6. Karar senin.** README değişikliğini istemezsen Claude yalnızca o dosyayı geri alır: önce ne olacağını gösterir, onayınla uygular. Diğer 42 dosya kalır.

### Diğer kartlar

**Kota dolmak üzereyse** iş gönderilmez, seçenek sunulur:

```text
Codex kotası %92 (5 saatlik pencere); bu işi göndermiyorum.
Sıfırlanma: bugün 17:40
[Bekle] [Claude yapsın] [Hafif modelle dene]
```

**Tam erişim gerekirse** (örneğin derleme aracı klasör dışına yazıyorsa) kartta "Tam erişim: AÇIK" satırı ve nedeni görünür. Seçenek **Tam erişimle gönder** olur ve onay yalnızca o tur için geçerlidir.

**Danış ve araştır işlerinde** Codex dosya değiştirmez. Sonuç kartında **Tamam** ve **Codex'e devam sorusu sor** seçenekleri çıkar.

## Kurulum

Gerekenler: [Claude Code](https://code.claude.com/docs/en/overview), Node.js 18 ya da üstü, git ve giriş yapılmış [Codex CLI](https://github.com/openai/codex) (0.167 ve üstü: `npm install -g @openai/codex`, ardından `codex login`).

```bash
git clone https://github.com/severumut/codex-agent-skill.git
mkdir -p ~/.claude/skills
cp -R codex-agent-skill/codex-agent ~/.claude/skills/
node ~/.claude/skills/codex-agent/scripts/durum.mjs --kontrol   # kurulumu denetler, kota harcamaz
```

Denetimin çıktısında `"tamam": true` görmelisin; görmezsen `sorunlar` satırı ne yapman gerektiğini yazar (ör. `codex login`). Claude Code açıksa yeniden başlat, sonra `/codex-agent durum` yazarak dene.

Yalnızca bir projede kullanmak için klasörü o projenin `.claude/skills/` altına koy. Claude'un kendiliğinden önermesini istemezsen kurulu `SKILL.md`'nin başlığına `disable-model-invocation: true` satırını ekle; skill o zaman yalnızca `/codex-agent` ile çalışır.

<details>
<summary>Güncelleme ve kaldırma</summary>

Güncellerken skill klasörünü yenisiyle değiştir. `~/.claude/codex-agent/` altındaki ayarların ve geçmişin korunur. `SKILL.md`'ye kendin bir satır eklediysen güncellemeden sonra yeniden ekle.

```bash
git -C codex-agent-skill pull
rm -rf ~/.claude/skills/codex-agent
cp -R codex-agent-skill/codex-agent ~/.claude/skills/
```

Kaldırmak için:

```bash
rm -rf ~/.claude/skills/codex-agent   # skill
rm -rf ~/.claude/codex-agent          # ayarlar, geçmiş ve iş klasörleri (isteğe bağlı)
```

</details>

## Kullanım

```text
/codex-agent LoginViewModel için birim testleri yaz
/codex-agent danış: docs/migration-plani.md'deki göç planını incele
/codex-agent araştır: Swift'te büyük JSON dosyalarını akışlı ayrıştırma yolları
/codex-agent durum       kota, çalışan ve son işler
/codex-agent modeller    model aileleri ve geçmişe dayalı öneriler
/codex-agent ayarlar     eşikler ve süreler (değişiklik onayla yapılır)
```

Doğal dil de olur: "bunu Codex'e yaptır", "Codex'e danışalım", "Codex araştırsın", "bunu Codex de incelesin".

<details>
<summary>Hangi işe hangi model?</summary>

Model adları sık değiştiği için skill aile adlarıyla çalışır ve güncel modeli her seferinde Codex'in kataloğundan okur.

| İş | Başlangıç seçimi |
|---|---|
| Angarya, biçim dönüştürme | luna · low |
| Günlük kod | sol · medium |
| Zor kod | sol · high (çok zorsa astra · high) |
| Araştırma | sol · high, web araması açık |
| Danışma, inceleme, mimari | astra · high |
| Görsel | terra · medium |

Kotayı hızlı harcayan xhigh düzeyini Claude kartta belirtir; max ve ultra yalnızca sen istersen kullanılır. Geçmiş biriktikçe `/codex-agent modeller` tabloda değişiklik önerir. Ayrıntı: [modeller.md](codex-agent/references/modeller.md).

</details>

## Güvenlik

> **Codex'in okuduğu her dosya OpenAI'a gider.** Skill, proje kodunu göndermenin kurumunca uygun olduğunu varsayar.

- Sır, kişisel veri ve üretim verisi gönderilmez. Görev metni gönderilmeden önce taranır; sır bulunursa iş gitmez.
- Codex, kişisel Codex ayarların olmadan ve token'ları ayıklanmış bir ortamda çalışır. İnternet ve web araması varsayılan olarak kapalıdır; yalnızca araştır işlerinde web araması açıktır.
- Commit, push ve PR yapılmaz. Sandbox'sız tam erişim yalnızca gerektiğinde ve o tur için senin onayınla verilir.
- İş bitince Codex'in çalıştırdığı riskli komutlar (push, yayın, uzak erişim, bulut istemcisi gibi) listelenir.
- Skill'in kayıtları `~/.claude/codex-agent/` altında, yalnızca sana açık durur. Geçmişte görev metni tutulmaz; iş klasörleri 7 gün saklanır.

Ayrıntı: [guvenlik.md](codex-agent/references/guvenlik.md).

## Daha fazlası

- [Çalışma mantığı](docs/calisma-mantigi.md): model seçimi, kota, geri alma, kayıt ve saklama
- [Örnekler](docs/ornekler.md): dokuz senaryo, kartlarıyla
- [Alınan kararlar](docs/kararlar.md): tasarım kararları ve gerekçeleri
- [Test planı](docs/test-plani.md): gerçek denemeler, sonuçlar, açık sorular

Geliştirmek istersen: `npm test` testleri sahte bir Codex'le çalıştırır; gerçek Codex'e ve ağa gitmez. Depo düzeni ve kurallar [AGENTS.md](AGENTS.md)'de.

## Durum ve sınırlar

v0.1.0, deneme sürümü. 42 otomatik test (sahte Codex ile) ve Codex CLI 0.167.2 ile 14 gerçek iş yapıldı; hepsi macOS'ta ve Node 26 ile. Codex'in ya da skill'in adının geçtiği isteklerde skill her seferinde seçildi, gereksiz yere hiç seçilmedi. Codex anılmadan yapılan önerilerin isabeti günlük kullanımda gözleniyor.

- Linux'ta denenmedi; script'ler yalnızca `git` ve `codex` komutlarını çağırdığı için çalışması beklenir. Windows desteklenmez.
- Codex'in sandbox'ı okumayı sınırlamaz. Görev metni gizli dosyaları okumayı yasaklar ve olay kaydı taranır; klasörde gizli dosya varsa Claude göndermeden önce uyarır.
- Tam erişimde Codex'in komutları git kimlik bilgilerine, SSH anahtarlarına ve oturum açılmış komut satırı araçlarına erişebilir. Push ve yayın görev metninde yasaktır ama teknik olarak engellenmez; yapıldıysa iş bitince listelenir.
- Codex'in genel talimat dosyası (`~/.codex/AGENTS.md`) büyük olasılıkla yine okunur; bu doğrulanmadı.
- Kişisel veri taraması e-posta ve Türkiye biçimlerine (telefon, TC kimlik, IBAN, plaka) göredir; her şeyi yakalamaz.
- Kota dolduğunda Codex'in hangi hatayı verdiği henüz görülmedi; skill o durumu kotayı yeniden okuyarak ayırt eder.

## Atıflar ve lisans

`relay.mjs`, [amelnagdy/delegate-skills](https://github.com/amelnagdy/delegate-skills) deposundaki codex-delegate'ten uyarlanmıştır (MIT). [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc) ve [trailofbits/skills](https://github.com/trailofbits/skills) yalnızca fikir kaynağıdır. Ayrıntı: [NOTICE.md](codex-agent/NOTICE.md).

codex-agent [MIT lisansıyla](LICENSE) dağıtılır. Aynı lisans dosyası kurulan `codex-agent/` klasöründe de durur.
