# Görev metni şablonları

Codex sohbeti görmez; görev metni işin tek kaynağıdır. relay metnin sonuna sabit kuralları ve rapor talimatını kendisi ekler: çalışma klasörü ve yazma sınırı, git işlemi yasağı, gizli dosya yasağı, internet ve web kuralı, rapor şeması. Bunları tekrar yazma.

## İskelet

```markdown
# Görev
<tek cümlelik amaç>

## Bağlam
<Codex'in bilmesi gereken arka plan, sohbette alınan kararlar, kısıtlar>

## Kapsam
- Okuyabileceğin yerler: <klasör ve dosyalar>
- Değiştirebileceğin dosyalar: <liste>   ← yalnızca yaptır; --izinli desenleriyle aynı
- Dokunma: <liste>

## Kurallar
- <işe özgü kurallar: stil, değişmeyecek API'ler, sürüm kısıtları>

## Kabul kriterleri
1. <ölçülebilir kriter>

## Doğrulama
<çalıştırılacak komutlar ya da kontrol yolu>
```

Yazarken:

- Türkçe yaz; kod, dosya ve komut adlarını olduğu gibi bırak.
- Kabul kriterleri ölçülebilir olsun. "Testler geçer" yerine "`swift test --filter LoginTests` hatasız biter" yaz.
- Sır, kişisel veri ve iç sistem adresi koyma. Şirket içi bir araçtaki (iş takip, wiki, veritabanı) bilgi gerekiyorsa onu sen topla ve arındırılmış özetini Bağlam'a yaz.
- Kısa tut. Gereksiz bağlam kota harcatır, eksik bağlam da düzeltme turu.
- Codex çalışma klasöründeki AGENTS.md'yi okur ve uygular. Projenin bir kuralı işle çelişiyorsa (rapor dili, dosya biçimi, test komutu) hangisinin geçerli olduğunu Kurallar'da açıkça yaz.

## Fiile göre ekler

### yaptır

- Değişiklik sınırları: hangi dosyalar değişir, hangi API'ler ve davranışlar aynı kalır.
- Test ve derleme komutları, stil kuralları.
- "Projede AGENTS.md varsa ona uy."
- Toplu işlerde beklenen dosya ya da değişiklik sayısı. Denetim bu sayıyı kontrol eder.

Örnek:

```markdown
# Görev
LoginViewModel için birim testleri yaz.

## Bağlam
LoginViewModel giriş formunu doğrular ve TokenStore'a token yazar. Projede XCTest kullanılıyor; ağ katmanı AuthClient protokolüyle soyutlanmış, testlerde sahte istemci kullanılmalı.

## Kapsam
- Okuyabileceğin yerler: Sources/Login/, Sources/Auth/AuthClient.swift
- Değiştirebileceğin dosyalar: Tests/LoginTests/ (yeni dosyalar dahil)
- Dokunma: Sources/ altındaki hiçbir dosya

## Kurallar
- Mevcut test yardımcılarını (Tests/Support/) kullan, yenisini yazma.
- Projede AGENTS.md varsa ona uy.

## Kabul kriterleri
1. Başarılı giriş, yanlış parola, ağ hatası ve boş alan senaryoları test edilir.
2. TokenStore'a yazma yalnızca başarılı girişte doğrulanır.
3. `swift test --filter LoginTests` hatasız biter.

## Doğrulama
`swift test --filter LoginTests`
```

### araştır

- Numaralı soru listesi.
- Kaynak kuralları:
  - birincil kaynak önce (resmi doküman, standart, kaynak kod, makale);
  - her iddiaya kaynak;
  - kaynağın yayın ya da güncelleme tarihi;
  - çelişen kaynaklar ayrıca yazılır.
- Kapsam dışı konular.
- Güncellik sınırı, ör. "2025'ten eski kaynakları yalnızca arka plan için kullan".

Örnek:

```markdown
# Görev
Swift'te büyük (100 MB üstü) JSON dosyalarını hızlı ve az bellekle ayrıştırma yollarını araştır.

## Bağlam
iOS 17+ uygulaması; şu an JSONDecoder ile tüm dosya belleğe alınıyor ve eski cihazlarda bellek uyarısı geliyor.

## Sorular
1. Akışlı (streaming) ayrıştırma için hangi kütüphaneler ve yerleşik yollar var?
2. Her yolun bellek ve hız ölçümü var mı; hangi koşullarda ölçülmüş?
3. Codable ile birlikte kullanılabiliyorlar mı?

## Kaynak kuralları
- Önce resmi doküman, kaynak kod ve ölçüm yayınlayan kaynaklar.
- Her iddiaya kaynak ve kaynağın tarihi.
- Çelişen ölçümleri ayrıca yaz.

## Kapsam dışı
Sunucu tarafı ayrıştırma, JSON dışı biçimler.
```

### danış

- İncelenecek şey: bir değişiklik, plan ya da metin. Codex çalışma klasörünü okuyabilir.
  - Kaydedilmemiş değişiklik için "değişikliği görmek için `git diff` çalıştır" yaz.
  - Plan ya da metin için dosya yolunu ver ya da metni Bağlam'a koy.
- Odak soruları.
- "Bulgu yoksa açıkça 'bulgu yok' de; olmayan sorun uydurma."
- Kendi görüşünü ve vardığın sonucu yazma; istediğin şey bağımsız bir ikinci görüş. "Ben şunu düşünüyorum, katılıyor musun?" gibi bir soru Codex'i senin cevabına yönlendirir.

Örnek:

```markdown
# Görev
docs/migration-plani.md'deki veritabanı göç planını incele.

## Bağlam
Plan, sipariş tablosunu iki tabloya bölüyor; göç canlı trafik altında yapılacak.

## Odak soruları
1. Göç sırasında veri kaybı ya da tutarsızlık riski var mı?
2. Geri dönüş adımları yeterli mi?
3. Kilit süresi uzayabilecek adımlar hangileri?

Bulgu yoksa açıkça "bulgu yok" de; olmayan sorun uydurma. Her bulguya plandaki yeri (bölüm ya da satır) ve somut bir senaryo yaz.
```

## Düzeltme notu

Düzeltme turunda yalnızca eksik olanı yaz:

- hangi kabul kriteri karşılanmadı;
- kanıtı ne (test çıktısı, dosya:satır);
- ne bekleniyor.

Önceki görev ve kurallar geçerlidir; relay bunu Codex'e hatırlatır.

```markdown
Kabul kriteri 1 eksik: ağ hatası senaryosu test edilmemiş (Tests/LoginTests/LoginViewModelTests.swift'te yok).
Ayrıca testAnyLogin testi TokenStore'u gerçek Keychain ile kullanıyor; Tests/Support/FakeTokenStore'u kullan.
```
