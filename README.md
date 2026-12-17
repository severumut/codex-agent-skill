# codex-agent

OpenAI Codex'i (Codex CLI) Claude Code içinde **alt ajan, yardımcı, araştırmacı ve danışman** olarak kullanmayı sağlayan bir Claude Code skill'i. Sen ne istediğini yazarsın. Claude işi tarif eder, Codex yapar, Claude sonucu denetler. Codex'e hiçbir iş, kullanıcı onay kartında "Gönder" demeden gitmez.

> **Durum: v0.1.0, deneme sürümü.** Script'ler sahte bir Codex ile test edildi (42 test). Gerçek Codex ile doğrulama denemeleri 16.12.2026'da yapıldı: 11 küçük iş ve her fiil için birer iş (yaptır, danış, araştır). Tetikleme değerlendirmesi 16/20: Codex'in ya da skill'in adının geçtiği isteklerin hepsinde skill seçiliyor ve yanlış öneri yok; Codex'in anılmadığı işlerde kendiliğinden öneri deneme haftasında gözlenecek. Sonuçlar ve açık kalanlar [test planında](docs/test-plani.md). Skill Türkçe yazılmıştır ve kullanıcıyla Türkçe konuşur.

## Ne yapar

| Fiil | Rol | Codex ne yapar | Örnek istek |
|---|---|---|---|
| yaptır | Alt ajan, yardımcı | Kod, test, doküman, veri dönüştürme, toplu angarya | "LoginViewModel için birim testleri yaz" |
| araştır | Araştırmacı | Kamuya açık konularda kaynak gösteren araştırma | "Swift'te büyük JSON'u hızlı ayrıştırmanın yolları" |
| danış | Danışman | Plan, kod, metin ya da karar için bağımsız ikinci görüş | "Bu cache tasarımında sorun görüyor musun?" |

Dört kazanç hedeflenir:

- **Token yönetimi.** Çok okuma ya da yazma gerektiren işler Codex'e gider; Claude yalnızca raporu ve kanıtları okur.
- **Angarya.** Tekrarlı işleri hafif bir model yapar; Claude önemli işe odaklanır.
- **İkinci göz.** Farklı bir model ailesi, farklı kör noktalar demektir.
- **Paralellik.** Codex arka planda çalışırken sen Claude'la devam edersin.

Skill şunları yapmaz:

- Codex'e şirket içi araçlara (iş takip, wiki, veritabanı, mesajlaşma) erişim vermez. Gerekirse bilgiyi Claude toplar ve kişisel veriden arındırılmış özetini görev metnine koyar.
- Commit, push, branch ya da PR yapmaz.
- Üretim ortamına ya da üretim verisine erişmez.
- Sormadan model değiştirmez, ücretli bir yola geçmez.
- Codex'in ayar dosyasını değiştirmez.

## Nasıl çalışır

```mermaid
flowchart TD
    A[İstek ya da Claude'un önerisi] --> B{Uygun mu?}
    B -- Hayır --> C[Claude yapar ya da nedenini söyler]
    B -- Evet --> D[Model, düzey, yer ve denetim seçimi]
    D --> E[Görev metni]
    E --> F[Tarama: sır, kişisel veri, kota]
    F --> G{Onay kartı}
    G -- Vazgeç --> H[İş kapanır]
    G -- Ayarları değiştir --> D
    G -- Gönder --> I[Codex arka planda çalışır]
    I --> J[Claude denetler]
    J -- Eksik var, en fazla 2 tur --> I
    J --> K{Sonuç kartı}
    K --> L[Tut · Düzelttir · Geri al]
```

1. **Uygunluk.** Claude beş soruya bakar. İş tek bir görev metniyle anlatılabilir mi? Sonuç doğrulanabilir mi? Şirket içi bir araç ya da sır, kişisel veri, üretim erişimi gerekiyor mu? Devretmek Claude'un yapmasından ucuz mu, ya da ikinci gözün veya paralelliğin bir değeri var mı?
2. **Seçim.** Claude model ailesini ve düşünme düzeyini önerir; kullanıcının seçimi geçerlidir. Ayrıca çalışma yerini (yazma yok, proje klasörü ya da çıktı klasörü) ve denetim seviyesini seçer.
3. **Onay kartı.** Kartta neyin, hangi modelle, nereye gideceği, neyin geri alınabileceği, internet ve web araması durumu, denetim seviyesi ve kota görünür. "Gönder" seçeneğinin önizlemesinde Codex'e gidecek metnin tamamı vardır.
4. **Çalışma.** Codex, kullanıcının Codex ayarlarından yalıtılmış olarak arka planda çalışır. Proje klasörüne yazacaksa önce dosya listesi tutulur (kopya alınmaz). Tam geri alma için kayıt yalnızca istenirse alınır.
5. **Denetim.** Denetimin derinliğini hatanın bedeli belirler (hafif, standart, sıkı). Sonuçta neyin doğrulandığı açıkça yazılır: "Codex yaptı · Claude doğruladı" ya da "Codex söyledi · doğrulanmadı".
6. **Sonuç.** Değişiklikleri tutmak, Codex'e düzelttirmek ya da geri almak kullanıcının kararıdır. Kayıt alındıysa geri alma tamdır. Kayıt yoksa yeni dosyalar silinir, git deposunda iş öncesinde temiz olan dosyalar son commit'e döner; geri alınamayanlar ayrıca listelenir.

Ayrıntılar için: [çalışma mantığı](docs/calisma-mantigi.md) · [alınan kararlar](docs/kararlar.md) · [örnekler](docs/ornekler.md).

## Gereksinimler

- [Claude Code](https://docs.claude.com/en/docs/claude-code)
- Node.js 18 ya da üstü. Script'ler yalnızca Node'un yerleşik modüllerini kullanır; `npm install` gerekmez.
- git
- [Codex CLI](https://github.com/openai/codex) kurulu ve giriş yapılmış olmalı: `npm install -g @openai/codex`, ardından `codex login`. 0.167 ve üstü sürümlerle yazıldı.
- macOS ya da Linux. Windows desteklenmez.

## Kurulum

Skill klasörünü Claude Code'un skill klasörüne kopyalayın:

```bash
cp -R codex-agent ~/.claude/skills/
```

Yalnızca bir projede kullanmak için klasörü o projenin `.claude/skills/` altına koyun.

Kurulumu kontrol edin. Bu komut yalnızca okur ve kotadan harcamaz:

```bash
node ~/.claude/skills/codex-agent/scripts/durum.mjs --kontrol
```

Claude uygun işlerde skill'i kendisi önerir; her seferinde `/codex-agent` yazmanız gerekmez. Skill'i yalnızca kendiniz çağırmak isterseniz `codex-agent/SKILL.md` başlığına `disable-model-invocation: true` satırını ekleyin. Claude o zaman kendiliğinden öneride bulunmaz.

## Kullanım

```text
/codex-agent LoginViewModel için birim testleri yaz
/codex-agent danış: docs/migration-plani.md'deki göç planını incele
/codex-agent araştır: Swift'te büyük JSON dosyalarını akışlı ayrıştırma yolları
```

Doğal dil de olur: "bunu Codex'e yaptır", "Codex'e danışalım", "Codex araştırsın", "bunu Codex de incelesin". Fiil ezberlemek gerekmez; Claude isteğe bakıp seçer.

Claude belirgin durumlarda kendisi de önerir: 10'dan fazla dosyada mekanik değişiklik, uzun ve çok kaynaklı bir araştırma, büyük bir değişiklik için ikinci göz, kararsız kalınan bir tasarım, paralel yürüyebilecek bir yan iş. Evet dersen işi hazırlar ve onay kartını gösterir. Aynı iş için bir kez sorar. "Bu oturumda Codex önerme" dersen susar.

Ek komutlar:

| Komut | Ne gösterir |
|---|---|
| `/codex-agent durum` | 5 saatlik ve haftalık kota, sıfırlanma saatleri, çalışan ve son işler, kullanımdan kalkacak modeller |
| `/codex-agent modeller` | Model aileleri, iş türüne göre başlangıç tablosu, geçmişe dayalı öneriler |
| `/codex-agent ayarlar` | Eşikler, kota dolunca davranış, süreler; değişiklik onayla yapılır |

Onay kartı örneği:

```text
Codex'e gidecek iş: LoginViewModel birim testleri
Fiil: yaptır · Model: <sol ailesinin güncel modeli> · medium · Yer: proje klasörü
Değiştirebileceği: Sources/Login/, Tests/LoginTests/ · klasör: ~/…/App
Geri alma: kayıt yok · yeni dosyalar silinir, iş öncesinde temiz olan dosyalar git ile geri döner
İnternet: kapalı · Web araması: kapalı
Denetim: standart (değişiklikleri okuyup testleri çalıştıracağım)
Kota: 5 saatlik %12 · haftalık %30
[Gönder] [Ayarları değiştir] [Vazgeç]
```

Sonuç kartı örneği:

```text
Codex bitirdi (4 dakika, düzeltme turu yok) · 3 dosya değişti
Codex yaptı · Claude doğruladı: testler geçti (12/12), kabul kriterleri 3/3
Dikkat: TokenStore için yalnızca başarılı senaryo test edilmiş
Kota: 5 saatlik %12 → %15
[Değişiklikleri tut] [Codex'e düzelttir] [Geri al]
```

## Model seçimi

Model adları sık değiştiği için skill aile adlarıyla çalışır ve güncel model kimliğini her seferinde Codex'in kataloğundan okur.

| İş | Başlangıç seçimi |
|---|---|
| Angarya, biçim dönüştürme | luna · low |
| Günlük kod | sol · medium |
| Zor kod | sol · high (çok zorsa astra · high) |
| Araştırma | sol · high, web araması açık |
| Danışma, inceleme, mimari | astra · high |
| Görsel | terra · medium |

Claude düzeyi işe göre standart düzeylerden önerir: low, medium, high, xhigh. xhigh kotayı belirgin şekilde hızlı harcar; Claude bunu kartta söyler. max ve ultra yalnızca siz isterseniz kullanılır. Fast katmanı her seferinde ayrıca sorulur. Geçmiş biriktikçe `/codex-agent modeller` tabloda değişiklik önerir. Ayrıntı: [modeller.md](codex-agent/references/modeller.md).

## Kota

Skill Codex kotasını her gönderimden önce ve sonra okur; okumak kotadan harcamaz.

- **%70'in altı:** normal.
- **%70–90:** uyarı ve bir basamak hafif model önerisi.
- **%90 ve üstü:** iş gönderilmez. Seçenekler: Bekle (sıfırlanma saatiyle) · Claude yapsın · Hafif modelle dene.

Skill hiçbir zaman sessizce başka bir yola geçmez. Limit sıfırlama hakkı varsa kartta bilgi olarak gösterilir ama skill bu hakkı kullanmaz. Ayrıntı: [kota-ve-hatalar.md](codex-agent/references/kota-ve-hatalar.md).

## Güvenlik

> **Codex'in okuduğu her dosya OpenAI'a gider.** Skill, proje kodunu göndermenin kurumunuzca uygun olduğunu varsayar ve bunu her işte sormaz. Sır, kişisel veri ve üretim verisi hiçbir durumda gönderilmez.

- Codex her işte `--ignore-user-config` ile çalışır. Kullanıcının Codex ayarlarındaki bağlantılar, eklentiler ve varsayılan izinler devreye girmez.
- İnternet ve web araması varsayılan olarak kapalıdır; araştır işlerinde web araması açıktır. İş gerektirirse Claude önerir ya da kullanıcı ister; açık oldukları kartta görünür. Arama sorgularına kod parçası ve şirket içi ad yazılmaz.
- **Tam erişim** (sandbox yok, internet açık) yalnızca gerektiğinde kullanılır; örneğin derleme ya da test araçları çalışma klasörü dışına yazıyorsa. Claude gerekçesiyle önerir ya da kullanıcı ister. Kartta "Tam erişim: AÇIK" satırı görünür ve iş yalnızca **Tam erişimle gönder** seçilirse gider. Onay o tur içindir. Klasör dışındaki değişiklikler izlenmez ve geri alınamaz. Commit, push ve yayın yasağı tam erişimde de geçerlidir.
- İş bitince Codex'in çalıştırdığı komutlar taranır. Git yazma, yayın, uzak erişim, bulut ya da veritabanı istemcisi, sistem değişikliği ve parola yöneticisi komutları sonuçta listelenir. Web araması açıksa gönderilen sorgular da listelenir.
- Codex'e giden ortam değişkenleri temizlenir; token'lar ve bulut kimlikleri geçmez. Codex'in komutları giriş kabuğu olmadan çalışır (`allow_login_shell=false`), bu yüzden `~/.zprofile` ve `~/.zlogin`'de dışa aktarılan değişkenler komutlara girmez. zsh her kabukta `/etc/zshenv`'i (varsa) ve `~/.zshenv`'i okur; token'ları orada tutmayın.
- Görev metni gönderilmeden önce sır, kişisel veri ve iç adres için taranır. Sır bulunursa gönderim durur ve bu engel aşılmaz. Taramadan sonra değişen metin gönderilmez.
- Aynı projede aynı anda tek yazma işi çalışır. Codex yazmadan önce dosya listesi tutulur; geri alma kaydı kullanıcı isterse ya da Claude gerekli görürse alınır. Git deposunda kayıt dosya kopyalamaz; git dışında klasörün kopyasıdır. Geri alma yalnızca onayla yapılır.
- Kalan risk: Codex'in sandbox'ı yazmayı sınırlar ama okumayı genelde sınırlamaz. Görev metni gizli dosyaları okumayı yasaklar ve olay kaydı taranır (aramadan çıkarma desenleri erişim sayılmaz). Yine de gizli dosya bulunan klasörlerde Claude göndermeden önce uyarır.

Ayrıntı: [guvenlik.md](codex-agent/references/guvenlik.md).

## Ayarlar ve veri

Skill'in verisi `~/.claude/codex-agent/` altında durur. Klasör yalnızca kullanıcıya açıktır.

| Dosya | İçerik | Saklama |
|---|---|---|
| `ayarlar.json` | Eşikler, kota dolunca davranış, iş süreleri, model tablosu düzeltmeleri | Kalıcı |
| `gecmis.jsonl` | Her iş için özet: model, düzey, süre, kota, sonuç, karar. Görev metni ve dosya içeriği tutulmaz. | Kalıcı |
| `katalog.json` | Son model kataloğu | 24 saatte bir yenilenir |
| `isler/<id>/` | Görev metni, Codex raporu, olay kaydı, dosya listesi; kayıt istendiyse yedekler | 7 gün |
| `kilitler/` | Projede çalışan yazma işinin kaydı | İş bitince silinir |

Varsayılan değerler: kota eşikleri %70 ve %90; iş üst süresi yaptır 30, araştır 20, danış 15 dakika; büyük çıktı eşiği 400 satır ya da 20 dosya; en fazla 2 düzeltme turu. Değiştirmek için `/codex-agent ayarlar`.

## Depo yapısı

```text
codex-agent/                 kurulacak skill
  SKILL.md                   tetikleme ve iş akışı
  NOTICE.md                  atıflar ve lisanslar
  references/                model, görev şablonu, denetim, kota, güvenlik; rapor şeması
  scripts/
    relay.mjs                işi hazırlar, tarar, Codex'i çalıştırır, sonucu kaydeder
    durum.mjs                kurulum, kota, katalog, işler, geçmiş (yalnızca okur)
    anlik.mjs                dosya listesi, geri alma kaydı, fark, geri alma
    ortak.mjs                ortak yardımcılar
tests/                       sahte Codex ve testler
evals/                       tetikleme örnekleri ve senaryo listesi
docs/                        kararlar, çalışma mantığı, örnekler, test planı
```

Testler ve değerlendirme örnekleri skill klasörünün dışında tutulur; kurulan klasör yalnızca çalışmak için gerekenleri taşır.

## Testler

```bash
npm test
```

Testler `tests/sahte-codex.mjs` adlı sahte bir Codex kullanır. Gerçek Codex'e ve ağa gidilmez, kotadan harcanmaz. Kapsanan konular: hazırlama ve kullanım hataları; düzey uyarıları; tarama ve gönderim kapıları; tam erişim onayı; dikkat edilecek komutlar; kota eşikleri; düzeltme turları; proje klasöründe kayıtlı ve kayıtsız yazma, fark, kilit ve geri alma; web araması; çıktı klasörü; zaman aşımı, durdurma ve hata türleri; durum komutları.

## Bilinen sınırlar

- Gerçek Codex ile doğrulama henüz yapılmadı. Olay biçimi, rapor şeması davranışı ve kota hata metinleri Codex 0.167.2'nin yardım metnine ve şemasına göre yazıldı.
- Kota ve katalog, Codex'in `app-server` arayüzünden okunur. Bu arayüz değişirse skill "kota okunamadı" uyarısı verir ve kullanıcıya sorar.
- Codex'in sandbox'ı okumayı sınırlamaz (yukarıdaki "Güvenlik" bölümü).
- Dikkat edilecek komutların tespiti kabuk komutlarını yaklaşık olarak ayrıştırır; tırnak içindeki komut ikamesi (`"$(…)"`) gibi durumları kaçırabilir. Komutları engellemez, yalnızca listeler.
- Kişisel veri taraması e-posta ile Türkiye biçimlerine göredir (telefon, TC kimlik numarası, IBAN, plaka) ve her şeyi yakalamaz; görev metnini Claude da okur.
- Windows desteklenmez.

## Atıflar ve lisans

`scripts/relay.mjs`, [amelnagdy/delegate-skills](https://github.com/amelnagdy/delegate-skills) deposundaki codex-delegate'ten uyarlanmıştır (MIT). [openai/codex-plugin-cc](https://github.com/openai/codex-plugin-cc) ve [trailofbits/skills](https://github.com/trailofbits/skills) (second-opinion) yalnızca fikir kaynağıdır. Ayrıntı ve lisans metni: [NOTICE.md](codex-agent/NOTICE.md).

Bu deponun lisansı henüz seçilmedi. Hangi lisans seçilirse seçilsin `relay.mjs`'in MIT bildirimi korunmalıdır.
