# Örnekler

Aşağıdaki örnekler skill'in nasıl davranacağını gösterir; gerçek çıktılar farklı olabilir. Model adları 16.12.2026 kataloğundan alındı. Skill model adlarını ezberlemez, her seferinde katalogdan okur.

## 1. Toplu angarya: yaptır, hafif model

> **Kullanıcı:** Sources altında eski `Logger.log(` çağrıları var, hepsini `AppLog.info(` yapalım. Ben bu arada giriş ekranına devam edeceğim.

Claude dosyaları sayar (42 dosya) ve önerir:

> Bunu Codex'e verebilirim: yaptır · gpt-6-luna · low · proje klasörü · denetim: hafif. Neden: 42 dosyada aynı mekanik değişiklik; sen giriş ekranına devam ederken arka planda yürür. Kota: 5 saatlik %12 · haftalık %30.

Kullanıcı kabul eder. Claude görev metnini yazar: amaç, beklenen dosya sayısı (42), değişmeyecek imzalar, derleme komutu. Onay kartı:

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

Kapsamda kaydedilmemiş dosya olmadığı için Claude geri alma kaydı önermez: iş öncesinde temiz olan dosyaları git zaten geri getirebilir.

Codex çalışırken Claude bu projede dosya değiştirmez. Kullanıcıya iş kimliğini ve üst süreyi söyler, giriş ekranı konusunda okuma ve planlama ile devam eder.

Sonuç kartı:

```text
Codex bitirdi (6 dakika, düzeltme turu yok) · 43 dosya değişti
Codex yaptı · Claude doğruladı: 42 dosyada 0 eski çağrı kaldı, derleme geçti, 5 örnek dosya doğru
Dikkat: README.md kapsam dışında değişmiş (örnek kodu güncellenmiş)
Kota: 5 saatlik %12 → %14
[Değişiklikleri tut] [Codex'e düzelttir] [Geri al]
```

Kullanıcı README değişikliğini istemez. Claude yalnızca o dosyayı geri alır: önce planı gösterir (`anlik.mjs geri-al --is <id> --yol README.md`), onaydan sonra `--onay` ile çalıştırır. Diğer 42 dosya kalır. Karar `kabul` olarak kaydedilir.

## 2. Araştırma: araştır, web açık

> **Kullanıcı:** iOS 18'de WKWebView arka plandan dönerken EXC_BAD_ACCESS veriyor. Olası nedenleri kaynaklarıyla araştırsın Codex.

Claude soruyu numaralı alt sorulara böler ve kaynak kurallarını yazar: birincil kaynak önce, her iddiaya tarih, çelişen kaynaklar ayrıca. Proje dosyası gerekmediği için `--cd` vermez; Codex boş bir klasörde çalışır.

```text
Codex'e gidecek iş: WKWebView arka plan dönüşü çökmesinin olası nedenleri
Fiil: araştır · Model: gpt-6.2-sol · high · Yer: yazma yok
Yerel dosya okumaz · dosya değiştirmez
İnternet: kapalı · Web araması: açık
Denetim: hafif (kilit iki kaynağı açıp kontrol edeceğim)
Kota: 5 saatlik %20 · haftalık %34
```

Sonuçta Claude kilit iki iddianın kaynağını açar. Biri kaynakta geçiyor, diğeri yalnızca bir forum yorumuna dayanıyor. Sonuç kartı ikisini ayırır:

```text
Codex bitirdi (9 dakika) · 7 kaynak
Codex yaptı · Claude doğruladı: süreç sonlandırma ve içerik süreci yeniden başlatma açıklaması (resmi doküman, 2025)
Codex söyledi · doğrulanmadı: belirli bir iOS sürümüne özgü hata iddiası (tek forum yorumu)
Kota: 5 saatlik %20 → %25
[Tamam] [Codex'e devam sorusu sor]
```

## 3. Danışma: bağımsız ikinci görüş

> **Kullanıcı:** Yazdığın migration planına ikinci bir göz lazım.

Claude görev metnine planın yolunu, bağlamı ve odak sorularını koyar. Kendi görüşünü ve vardığı sonucu koymaz; "bulgu yoksa açıkça 'bulgu yok' de" der. Plan, veritabanının sürüme özgü kilit davranışına dayandığı için Claude web aramasını da önerir (`--web live`); kullanıcı kabul eder.

```text
Codex'e gidecek iş: Sipariş tablosu göç planı incelemesi
Fiil: danış · Model: gpt-6.3-astra · high · Yer: yazma yok
Okuyacağı klasör: ~/…/backend · dosya değiştirmez
İnternet: kapalı · Web araması: açık
Denetim: standart (her bulguyu planda ve kodda kontrol edeceğim)
Kota: 5 saatlik %25 · haftalık %36
```

Codex dört bulgu verir. Claude her birini kodda kontrol eder ve sonucu şöyle sunar:

- **Katılıyorum (2):** dolum adımında kilit süresi uzayabilir (veritabanının belgesiyle doğrulandı); geri dönüş betiği yeni tabloyu silmiyor.
- **Katılmıyorum (1):** "yabancı anahtar eksik" bulgusu yanlış; anahtar 3. adımda ekleniyor (dosya:satır).
- **Belirsiz (1):** çift yazma sırasında gecikme etkisi ölçülmeden bilinemez; yük testi öneriyorum.

Codex'in hak verdiği noktalar kanıt sayılmaz; her biri ayrıca kontrol edilir.

## 4. Çeviri: çıktı klasörüne üretim

> **Kullanıcı:** tr Localizable.strings'i (1.200 satır) İngilizce ve Almancaya çevirtelim, %@ ve {0} bozulmasın.

Yeni dosya üretildiği için yer çıktı klasörüdür. Codex projeyi okur ama yalnızca çıktı klasörüne yazar.

```text
Codex'e gidecek iş: Localizable.strings İngilizce ve Almanca çevirisi
Fiil: yaptır · Model: gpt-6.2-sol · medium · Yer: çıktı klasörü
Yazacağı klasör: ~/…/ceviri-cikti · okuyacağı klasör: ~/…/App
İnternet: kapalı · Web araması: kapalı
Denetim: standart (anahtar sayısı, yer tutucular, 20 cümle örneği)
Kota: 5 saatlik %30 · haftalık %38
```

Claude üç dosyadaki anahtar sayılarını karşılaştırır (1.212 / 1.212 / 1.212) ve yer tutucuları sayar. Bir anahtarda `%@` kaybolmuş, bunu bulur. Düzeltme turu ister:

```markdown
Kabul kriteri 2 karşılanmadı: de/Localizable.strings'te "cart.total" anahtarında %@ yer tutucusu yok (satır 418). Yer tutucuları kaynakla aynı sırada koru.
```

İkinci turdan sonra sonuç kartında "Tamam · Codex'e düzelttir · Çıktıyı sil" seçenekleri çıkar. Dosyaları projeye taşımak kullanıcının kararıdır.

## 5. Kota dolmak üzere

Kota %92 iken yeni bir iş istenir. Claude işi göndermez, seçenek kartı gösterir:

```text
Codex kotası %92 (5 saatlik pencere); bu işi göndermiyorum.
Sıfırlanma: bugün 17:40
[Bekle] [Claude yapsın] [Hafif modelle dene]
```

- **Bekle:** Kullanıcı 17:40'tan sonra yeniden ister; iş kaydı 7 gün durur.
- **Claude yapsın:** İş Codex'siz devam eder.
- **Hafif modelle dene:** Küçük bir iş için luna · low ile yeni bir kart. Limit tamamen doluysa bu seçenek görünmez.

Hesapta limit sıfırlama hakkı varsa kartta bilgi olarak yazar; skill bu hakkı kullanmaz.

## 6. Claude'un önermediği işler

| İstek | Neden önermez |
|---|---|
| "Şu fonksiyondaki yazım hatasını düzelt" | Küçük iş; anlatıp denetlemek yapmaktan pahalı |
| "Jira'daki şu işi özetle" | Şirket içi araç gerekiyor. Codex'e erişim verilmez; Claude kendisi yapar. |
| "Üretim veritabanından son 7 günün ilan sayısını çıkar" | Üretim erişimi gerekiyor; bu engel aşılmaz |
| "Müşteriye iade e-postası yaz, fiyat farkını da belirt" | Müşteri metni, fiyat ve iade taahhüdü. Sıkı alan; Claude taslak yazar, Codex olsa olsa danışman olur. |
| "Bu testin neden kırıldığına bak" (çıktı sohbette) | Sohbet bağlamına sıkı bağlı, kısa bir hata ayıklama |

Kullanıcı bu işlerden birini açıkça Codex'e vermek isterse Claude nedenini söyler. 3. ve 4. uygunluk sorusundaki engeller (şirket içi araç; sır, kişisel veri, üretim) aşılmaz. Diğerlerinde kullanıcının isteği geçerlidir.

## 7. Ek komutlar

**`/codex-agent durum`**

```text
Kota: 5 saatlik %14 (sıfırlanma 15:20) · haftalık %31 (sıfırlanma Pazartesi 09:00)
Çalışan iş: 20261216-142210-a1b2 · yaptır · 4 dakikadır · üst süre 30 dakika
Son işler: 3 tamamlandı, 1 geri alındı
Kullanımdan kalkacak: gpt-5.6-sol (23.12.2026; yerine gpt-6.2-sol)
```

**`/codex-agent modeller`**

```text
astra: gpt-6.3-astra · sol: gpt-6.2-sol · luna: gpt-6-luna · terra: gpt-6.1-terra
Son 30 günde 14 iş. angarya · luna · low: 5 işin 3'ünde düzeltme turu gerekti.
Öneri: angarya için luna · medium. Onaylarsan ayarlara yazarım.
```

**`/codex-agent ayarlar`**

> **Kullanıcı:** Kota dolunca bana sormasın, direkt sen yap.

Claude değişikliği gösterir (`kota_dolunca: "sor"` → `"claude_yapsin"`), onay alır, `ayarlar.json`'a yazar ve `durum.mjs --ayarlar` ile uyarı kalmadığını doğrular.

## 8. Tam erişim gerektiren bir iş

> **Kullanıcı:** ImageCache için birim testlerini Codex yazsın ve simülatörde çalıştırsın.

Önceki bir denemede sandbox, test aracının çalışma klasörü dışındaki derleme klasörüne yazmasını engellemişti (`engeller`: `yazma_engeli`). Claude tam erişimi önerir ve nedenini söyler:

> Bu iş sandbox'ta tamamlanamıyor: test aracı çalışma klasörü dışına yazıyor ve simülatör gerekiyor. Tam erişimle gönderebilirim; Codex makinede her yere yazabilir ve internete çıkar. Commit, push ve yayın yasağı geçerli kalır.

Onay kartı:

```text
Codex'e gidecek iş: ImageCache birim testleri
Fiil: yaptır · Model: gpt-6.2-sol · high · Yer: proje klasörü
Tam erişim: AÇIK · sandbox yok: makinede her yere yazabilir, her dosyayı okuyabilir, internete çıkabilir · çalışma klasörü dışındaki değişiklikler izlenmez, geri alınamaz
Neden tam erişim: test aracı çalışma klasörü dışına yazıyor ve simülatör gerekiyor
Değiştirebileceği: Tests/ImageCacheTests/ · klasör: ~/…/App
Geri alma: kayıt yok · yeni dosyalar silinir, iş öncesinde temiz olan dosyalar git ile geri döner
İnternet: açık (tam erişim) · Web araması: kapalı
Denetim: standart (testleri kendim de çalıştıracağım)
Kota: 5 saatlik %20 · haftalık %35
[Tam erişimle gönder] [Ayarları değiştir] [Vazgeç]
```

Kullanıcı **Tam erişimle gönder** der; Claude `calistir --is <id> --tam-erisim-onayli` çalıştırır. Sonuç kartı:

```text
Codex bitirdi (9 dakika, düzeltme turu yok) · 2 dosya değişti · tam erişim
Codex yaptı · Claude doğruladı: 14 testin 14'ü geçti (Claude yeniden çalıştırdı)
Çalışma klasörü dışında: derleme klasörüne yazdı (raporda), kurulum yok · dikkat edilecek komut yok
Kota: 5 saatlik %20 → %26
[Değişiklikleri tut] [Codex'e düzelttir] [Geri al]
```

Kullanıcı bir düzeltme turu isterse kart yeniden gösterilir, çünkü tam erişim onayı tura özeldir. Codex bir push ya da yayın komutu çalıştırmış olsaydı `riskli_komutlar` bunu listeler ve Claude etkisini kullanıcıyla hemen kontrol ederdi.

## 9. Kaydedilmemiş değişiklik varken: geri alma kaydı

> **Kullanıcı:** Login klasöründeki view model'lere doküman yorumu ekletelim.

Kullanıcının `Sources/Login/` altında kaydedilmemiş iki dosyası var. `hazirla` bunu bildirir ve Claude önerir:

> Kapsamda kaydedilmemiş iki dosyan var (LoginViewModel.swift, LoginState.swift). Kayıt almadan gönderirsem Codex bunlara dokunduğunda geri alamam ve onun değişikliğini seninkinden ayıramam. İstersen önce commit'le, istersen geri alma kaydı alayım. Git deposunda kayıt dosya kopyalamaz, neredeyse bedavadır.

Kullanıcı "kayıt al" der. Claude işi `--kayit` ile yeniden hazırlar. Onay kartı:

```text
Codex'e gidecek iş: Login view model'lerine doküman yorumu
Fiil: yaptır · Model: gpt-6-luna · low · Yer: proje klasörü
Değiştirebileceği: Sources/Login/ · klasör: ~/…/App
Geri alma: kayıt alınacak (git kaydı, dosya kopyalanmaz)
İnternet: kapalı · Web araması: kapalı
Denetim: hafif (derleme ve 3 örnek dosya)
Kota: 5 saatlik %18 · haftalık %33
[Gönder] [Ayarları değiştir] [Vazgeç]
```

Kayıt alındığı için fark yalnızca Codex'in eklediği yorumları gösterir. Kullanıcının kaydedilmemiş değişiklikleri farka karışmaz; geri almada da korunur.

Git deposu olmayan bir klasörde kayıt, klasörün kopyasıdır ve büyüklüğü kartta yazar: "Geri alma: kayıt alınacak (klasörün kopyası: 1.240 dosya, yaklaşık 38 MB)". Kayıt yoksa kart "Geri alma: kayıt yok · yalnızca Codex'in yeni oluşturduğu dosyalar silinebilir" der.
