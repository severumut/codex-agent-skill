# Model ve düzey seçimi

Model adları sık değişir. Bu yüzden skill aile adlarıyla çalışır ve güncel model kimliğini her seferinde Codex'in kataloğundan okur:

```bash
node "$S/durum.mjs" --katalog                 # 24 saatlik önbellekten
node "$S/durum.mjs" --katalog --yenile --tum  # yeniden okur, bütün modelleri listeler
```

Çıktıda her ailenin güncel modeli (`aileler.<aile>.guncel`), iş türüne göre başlangıç seçimi (`baslangic_tablosu`) ve kullanımdan kalkacak modeller (`emekliye_ayrilacaklar`) bulunur.

## Aileler

| Aile | Ne için | Not |
|---|---|---|
| astra | En yetenekli: danışma, inceleme, mimari, zor işler | Varsayılan düzeyi düşük olabilir; danışmada `high` ver |
| sol | Kod ve günlük işler için ana model | Bağlam penceresi büyük |
| luna | Hızlı ve ucuz: angarya, biçim dönüştürme, toplu mekanik değişiklik | En yüksek düzeyleri olmayabilir |
| terra | Görsel anlama: ekran görüntüsü, tasarım karşılaştırma | Bağlam penceresi büyük |

Örnek olarak 16.12.2026'daki katalog: astra gpt-6.3-astra (272K), sol gpt-6.2-sol (500K), luna gpt-6-luna (272K), terra gpt-6.1-terra (500K). Bu adlara güvenme; seçimi katalogdan yap.

- Bir ailenin "güncel" modeli, katalogdaki en yeni, görünür ve kalkış tarihi olmayan modelidir.
- Eski ve gizli modeller kullanıcı istemedikçe seçilmez.
- Kalkış tarihi olan bir modeli kullanıcı isterse tarihini ve yerine geçecek modeli söyle.
- Seçilen model katalogda yoksa `relay.mjs hazirla` uyarı verir. Aynı ailenin güncel modelini öner ve bunu söyle.

## Düzeyler

Codex'in kataloğundaki düzeyler: low, medium, high, xhigh, max, ultra. Her model hepsini desteklemez; desteklenenleri katalogdaki `duzeyler` listesi gösterir (luna'da ultra yok).

**Standart düzeyler low, medium, high ve xhigh'dır.** Düzeyi işe göre bunlardan sen önerirsin:

| Düzey | Ne için |
|---|---|
| low | Mekanik ve iyi tarif edilmiş işler: angarya, biçim dönüştürme |
| medium | Günlük kod ve doküman işleri |
| high | Zor ya da çok dosyalı işler, araştırma, danışma ve inceleme |
| xhigh | high'ın yetmeyeceği belli olan zor işler: karmaşık hata ayıklama, ince bir mimari karar, uzun ve çok adımlı akıl yürütme |

- xhigh kotayı belirgin şekilde hızlı harcar. Önerirsen kartta bunu söyle; ayrıca sormana gerek yok.
- **max ve ultra isteğe bağlıdır:** yalnızca kullanıcı isterse kullanılır ve kotaya etkisi söylenir. `relay.mjs hazirla` bu düzeylerde uyarı verir.
- Katalog ultra'yı "otomatik iş dağıtımlı en yüksek akıl yürütme" diye tanımlar: Codex işi kendi alt ajanlarına bölebilir. Codex 0.167.2 ile yapılan bir denemede API'nin hata mesajı kabul ettiği düzeyleri none, minimal, low, medium, high, xhigh ve max olarak saydı; ultra bu listede yoktu. Gerçek denemede (16.12.2026, gpt-6.2-sol) Codex ultra'yı hata vermeden çalıştırdı; basit bir işte alt ajan açılmadı. Codex'in ultra'yı API'ye nasıl ilettiği ve karmaşık bir işi nasıl böldüğü doğrulanmadı.
- Fast katmanı (`--hizli`) 1,5–2 kat hız verir ama çoğu modelde kotayı daha hızlı harcar. Bunu da her seferinde sor; katalogdaki `hizli_katman` açıklamasını kullan. relay Codex'e `service_tier=fast` geçer; Codex bu değeri gerçek denemede hatasız kabul etti (Codex'teki değerler `fast` ve `flex`; katalogda API karşılığı `priority`).

## Başlangıç tablosu

| İş (`baslangic_tablosu.is`) | Aile · düzey |
|---|---|
| angarya: biçim dönüştürme, toplu mekanik değişiklik | luna · low; kalite yetmezse medium |
| gunluk_kod | sol · medium |
| zor_kod: zor ya da çok dosyalı kod işi | sol · high; çok zorsa astra · high |
| arastirma | sol · high, web araması açık; derin ya da çelişkili konuda astra · high |
| danisma: danışma, inceleme, mimari, zor hata ayıklama | astra · high |
| gorsel: ekran görüntüsü, tasarım karşılaştırma | terra · medium |
| buyuk_baglam: yaklaşık 200K token üstü malzeme | bağlam penceresi büyük aile: sol ya da terra |

Kalibrasyonla onaylanmış bir değişiklik varsa tablo satırında `kaynak: "kalibrasyon"` görünür.

## Kurallar

- Tablo başlangıç noktasıdır. Düzeyi işin zorluğuna göre bir basamak oynatabilirsin; high'ın yetmeyeceği belli olan işlerde xhigh öner.
- Kota %70–90 arasındaysa bir basamak hafif öner: astra'dan sol'a, sol'dan luna'ya, xhigh'dan high'a ya da high'dan medium'a.
- Kullanıcının seçimi geçerlidir; sen yalnızca gerekçeni söylersin.
- Kullanıcı cümleyle değiştirebilir: "astra ile", "luna yeter", "high düşünsün".
- Onay kartında modeli, düzeyi ve varsa Fast'i açıkça yaz.

## Kalibrasyon

Her tur geçmişe yazılır: model, düzey, süre, kota farkı, sonuç, tur sayısı ve kullanıcının kararı. Kalibrasyon şu iki durumda yapılır:

- kullanıcı `/codex-agent modeller` çalıştırdığında;
- `durum.mjs` `kalibrasyon.oneri_zamani: true` döndüğünde: en az 10 iş birikmiş ve ya hiç kalibrasyon yapılmamış ya da sonuncusunun üstünden 30 gün geçmiş.

Adımlar:

1. `node "$S/durum.mjs" --gecmis` çıktısını özetle. Hangi model ve düzey hangi işte ne kadar sürdü? Ne kadar kota harcadı? Kaç kez düzeltme gerekti, kaç sonuç geri alındı ya da reddedildi?
2. Tabloda değişiklik öner. Örnek: "Angarya işlerinde luna · low 4 işin 3'ünde düzeltme istedi; medium'a çıkalım."
3. Kullanıcı onaylarsa `ayarlar.json`'a yaz:

   ```json
   {
     "model_duzeltmeleri": { "angarya": { "aile": "luna", "duzey": "medium" } },
     "kalibrasyon_tarihi": "2027-01-20"
   }
   ```

4. `node "$S/durum.mjs" --ayarlar --katalog` ile uyarı kalmadığını ve tablonun değiştiğini doğrula.

Kota farkı, aynı anda çalışan başka Codex kullanımını da içerebilir. Tek bir işe değil, eğilime bak. Yüzde tam sayıdır: 16.12.2026 denemesinde aynı küçük okuma işi kotayı luna'da %0, sol ve astra'da %1 artırdı. Daha ince ölçü, geçmişteki çıktı ve akıl yürütme token ortalamalarıdır (`ort_cikti_token`, `ort_akil_yurutme_token`).
