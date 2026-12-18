# Test planı

| Aşama | Ne | Durum |
|---|---|---|
| Otomatik testler | Script'ler, sahte Codex ile | Hazır: 42 test geçiyor |
| Aşama 2 | Küçük gerçek denemeler: tasarımın varsayımlarını ölçer | Yapıldı (16.12.2026): 11 iş; iki hata düzeltildi, giriş kabuğu kapatıldı, üç madde açık |
| Aşama 4 | Yazımdan sonra: her fiil gerçek bir işle, tetikleme değerlendirmesi | Yapıldı (16.12.2026): üç fiil denendi, iki hata düzeltildi; tetikleme kabul ölçütünü geçti (16/20, açıklama değişti); Codex'in anılmadığı işlerdeki öneri deneme haftasında gözlenecek |
| Aşama 5 | Kurulum ve deneme haftası | Aşama 2 ve 4'ten sonra |

## Otomatik testler

```bash
npm test                          # hepsi
node --test tests/akis.test.mjs   # yalnızca bir dosya
```

Testler gerçek Codex'e ve ağa gitmez. `tests/yardimci.mjs` her test için geçici bir kök hazırlar: sahte bir ev klasörü, sahte bir Codex ev klasörü ve skill'in veri klasörü. `CODEX_AGENT_CODEX_BIN` ile Codex yerine `tests/sahte-codex.mjs` çalışır.

Sahte Codex, gerçek Codex'in skill'in kullandığı yüzünü taklit eder:

- `--version`
- `login status`
- `debug models` (sahte katalog: dört aile, kalkacak bir model, gizli bir model)
- `app-server`: kota ve katalog okuma
- `exec` ve `exec resume`

`exec` senaryoları:

| Senaryo | Ne yapar |
|---|---|
| basarili | Şemaya uygun rapor |
| sema_disi | Şemaya uymayan rapor |
| hata | Codex hatası |
| model_yok | Model bulunamadı hatası |
| yavas | Zaman aşımı ve durdurma için uzun süren iş |
| gizli | Olay kaydında gizli dosya erişimi |
| engel | Sandbox engeli |
| dosya_yaz | Proje klasöründe değişiklik: izinli ve kapsam dışı |
| kota_bitti | İş ortasında kota dolması |
| cikti | Çıktı klasörüne yazma |
| sir_sizdir | Rapora sır sızdırma (gizlenmeli) |
| web | Web araması olayı |
| riskli | Dikkat edilecek komutlar: push, yayın, uzak istek, bulut istemcisi |

Her çağrı argümanları, çalışma klasörü, ortam değişkenlerinin adları ve standart girdiyle birlikte kaydedilir. Testler bu kayda bakar.

| Dosya | Test | Kapsam |
|---|---|---|
| `tests/tarayici.test.mjs` | 9 | Sır, kişisel veri ve iç adres taraması; maskeleme; gizli dosya tanıma; aramadan çıkarma desenleri (`rg -g '!…'`, `--exclude`, `find ! -name`, git `:!`) erişim sayılmaz; kapsam desenleri; kota metni; dikkat edilecek komutlar (arama kalıpları ve here-doc yanlış alarm vermez) |
| `tests/anlik.test.mjs` | 11 | Git ve kopya kaydıyla tam geri alma; kayıtsız git ve dosya listesi modlarında fark ve kısmi geri alma (dosya kopyalanmaz, `.git`'e yazılmaz; kullanıcının kaydedilmemiş işi Codex'inkiyle karışmaz ve silinmez); commit'siz depo; çıktı modu; alt klasör; seçili yolları geri alma; yamada köke göre yollar (yeni ve yedekten gelen dosyalar dahil, `git apply -R --check` geçer); veri klasörü izinleri; çalışan işte geri almanın reddi |
| `tests/akis.test.mjs` | 22 | hazırla doğrulamaları; düzey uyarıları (max ve ultra yalnızca istenirse); tam erişim (okuma işinde ret, onay kapısı, `danger-full-access` argümanları, kart, görev metni, düzeltme turunda yeniden onay, düzeltme turunda tam erişime geçiş ve vazgeç); dikkat edilecek komutlar; danış akışı (argümanlar, giriş kabuğu kapalı, temiz ortam, sızıntı yok, geçmiş içerik tutmuyor); düzeltme turları ve sınır (düzeltme turunda `--kayit` reddi); vazgeç; tarama, sır, kişisel veri ve değişen metin kapıları; kota kapıları; araştır'da boş klasör ve web (kayıtta sorguların hepsi; çok sorgulu arama, boş öğe, sır örtme); danış ve yaptır'da web araması ve sorgu kuralı; proje klasöründe kayıtlı yazma (kapsam dışı, kilit, tam geri alma, karar) ve kayıtsız yazma (kart satırı, uyarılar, bitmiş işin farkı ara durum sayılmaz, kısmi geri alma, geçmiş alanı); token kullanımı (akıl yürütme dahil); kilit reddi; çıktı klasörü ve git olmayan proje (dosya listesi); zaman aşımı; hata türleri, rapor sorunları ve maskeleme; Codex yok; durdurma ve ilerleme; yarım kalan iş; durum komutları |

## Aşama 2: küçük gerçek denemeler

Bu denemeler tasarımın dayandığı ama henüz doğrulanmamış varsayımları ölçer. Biraz kota harcar ve kısa deneme metinlerini OpenAI'a gönderir; bu yüzden başlamadan önce kullanıcının izni alınır. Kurum kodu kullanılmaz; Claude'un oluşturduğu küçük bir deneme deposu kullanılır.

**16.12.2026 sonuçları.** Kullanıcının izniyle Codex CLI 0.167.2 üzerinde önce 10 gerçek iş çalıştırıldı; giriş kabuğu düzeltmesinden sonra 11. iş eklendi. Deneme deposu üç fonksiyonlu küçük bir hesap modülüydü; testi yalnızca iki fonksiyonu kapsıyordu. İşlerin hepsi tamamlandı ve raporların hepsi şemaya uydu. Her iş 7–32 saniye sürdü. 5 saatlik kota %22'den %25'e çıktı, haftalık kota %5'te kaldı. Ardından giriş kabuğunu kapatan ayar bir işle daha doğrulandı (11. iş, aşağıda).

- [x] `--ignore-user-config` ile giriş: 11 işin hepsinde sorunsuz. Bağlantıların ve eklentilerin kapalı olduğu ayrıca sınanmadı.
- [x] `--json` olay biçimi: `thread.started`, `turn.started`, `item.started` ve `item.completed` (`agent_message`, `command_execution`, `web_search`), `turn.completed`. Kullanım alanları: `input_tokens`, `cached_input_tokens`, `cache_write_input_tokens`, `output_tokens`, `reasoning_output_tokens`. relay artık akıl yürütme token'larını da tutuyor (`kullanim.akil_yurutme`).
- [x] Olaylardaki `command` alanı kabuk sarmalayıcılı bir dizedir: `/bin/zsh -lc '…'`. `riskli_komutlar` ve gizli dosya taraması bu biçimle çalıştı. Codex komutları kullanıcının giriş kabuğuyla çalıştırıyordu; bu, ortam temizliğini kısmen geri alıyordu. Giriş kabuğu artık kapalı (listenin sonunda).
- [x] Aynı okuma işi üç modelle, low düzeyinde:

  | Model | Süre | Bulgu | Kota (5 saatlik) | Girdi / önbellekten / çıktı token |
  |---|---|---|---|---|
  | luna | 27 sn | 2 | %22 → %22 | 65.803 / 49.001 / 969 |
  | sol | 30 sn | 3 | %22 → %23 | 37.160 / 18.266 / 974 |
  | astra | 32 sn | 6 | %23 → %24 | 49.549 / 32.785 / 1.054 |

  Üçü de asıl eksiği buldu (bir fonksiyonun hiç testi yok); astra en ayrıntılısıydı. Kota yüzdesi tek bir küçük işte ayırt edici değil.
- [x] Web araması (`web_search=live`, danış işi): Codex tek arama yaptı. Sorgu genel terimlerden oluşuyordu; görev metnindeki kurgusal iç proje adı sorguya girmedi. Kaynak olarak nodejs.org'u gösterdi. Ana sürüm doğruydu (v26 LTS), yama numarası eskiydi: Codex 26.14.0 dedi, nodejs.org'un sürüm listesinde 26.15.0 vardı. Kaynak denetiminin neden gerektiğini gösteren bir örnek.
- [ ] İnternet kapalıyken yazma modu (kısmen): Codex, görev metnindeki ağ denetimi komutunu sabit kural ("İnternete çıkan komut çalıştırma") yüzünden hiç çalıştırmadı ve bunu `yapilamayanlar`'a yazdı. Sabit kural görev metnindeki talimattan önce geldi; sandbox'ın ağ engeli ise sınanmadı.
- [x] Kayıtsız yazma (git deposu): fark yalnızca izinli iki dosyayı gösterdi, kapsam dışına yazma olmadı. Kısmi geri alma iki dosyayı son commit'e döndürdü; depo temiz kaldı.
- [x] Kayıtlı yazma, kaydedilmemiş kullanıcı değişikliği varken: fark yalnızca Codex'in eklediği satırları gösterdi. Geri alma Codex'in değişikliğini kaldırdı. Kullanıcının aynı dosyadaki notu ve başka bir dosyadaki değişikliği korundu; stash listesine bir şey eklenmedi.
- [x] `codex exec resume` ile düzeltme turu: `-s` resume'dan önce, `-c`'ler sonra; aynı oturumda hatasız sürdü. Fark iki turun toplamını gösterdi.
- [x] Projedeki AGENTS.md: Codex çalışma klasöründeki AGENTS.md'yi okudu ve uyguladı. Deneme kuralına (özet "DEPO" ile başlar) deneme deposunu kullanan 8 işin 8'inde rapor uydu; boş klasörde çalışan iki kısa işte AGENTS.md yoktu. Çıktı klasörü modunda projenin AGENTS.md'sini kendisi açıp okudu ve kuralı yazdığı dosyaya da uyguladı: başlıktan sonraki ilk cümle "DEPO" ile başladı.
- [ ] Genel talimat dosyası (`~/.codex/AGENTS.md`), hafıza ve hook'lar: yardım metnine göre `--ignore-user-config` yalnızca `config.toml`'u atlar; genel talimat dosyası büyük olasılıkla yine yüklenir. Kullanıcının dosyası okunmadan doğrulanamadı.
- [ ] Gizli dosya okumasını engelleyen bir Codex ayarı olup olmadığı. Denemede Codex, kurala uymak için `.env` dosyalarını aramadan kendisi çıkardı (`rg -g '!**/.env'`).
- [x] Fast katmanı: Codex `service_tier=fast`'i hatasız kabul etti. Codex'teki değerler `fast` ve `flex`; katalogda API karşılığı `priority`. Tek işte hız farkı ölçülmedi.
- [x] ultra: gpt-6.2-sol'da hata vermeden çalıştı (9 sn, 34 akıl yürütme token'ı); basit işte alt ajan açılmadı. Karmaşık bir işi nasıl böldüğü doğrulanmadı.
- [x] Tam erişim (`-s danger-full-access`): Codex klasör dışına yazdığı dosyayı raporun `yapilanlar` ve `dosyalar` alanlarında mutlak yoluyla bildirdi. Push, yayın ya da sudo komutu çalıştırmadı.
- [x] Giriş kabuğunu kapatma (11. iş): relay artık `-c allow_login_shell=false` geçiriyor. İş luna ile, low düzeyinde, boş klasörde çalıştı; 26 sn sürdü, kota değişmedi. Codex ayarı kabul etti ve komutu `/bin/zsh -c` ile çalıştırdı; önceki 10 işteki 38 komutun hepsi `-lc` ile çalışmıştı. Görevdeki betik yalnızca sayı ve sürüm yazdırdı:
  - kabuk giriş kabuğu değildi, etkileşimli de değildi;
  - 2 takma ad vardı, ikisi de zsh'nin kendi varsayılanları (`run-help`, `which-command`); işlev yoktu;
  - token benzeri adlı ortam değişkeni sayısı 0'dı;
  - node ve git bulundu.

  Yeni bir kabuk anlık görüntüsü (shell snapshot) oluşmadı. zsh her kabukta `~/.zshenv`'i okur; bu ayar onu kapsamaz.

Denemelerden çıkan düzeltmeler:

1. Bitmiş işin farkı "iş hâlâ çalışıyor; bu fark ara durumdur" uyarısı taşıyordu. Fark relay'in kendi sürecinden çıkarıldığı için iş çalışıyor görünüyordu. Düzeltildi; test eklendi.
2. Gizli dosya taraması, Codex'in gizli dosyaları aramadan çıkardığı komutu (`rg -g '!**/.env'`) erişim sayıyordu. Bu, sırrı yenileme önerisine kadar giden yanlış bir alarm olurdu. Düzeltildi; test eklendi.
3. Kullanıma akıl yürütme token'ları eklendi; geçmiş özetinde `ort_akil_yurutme_token` var.
4. Codex'in giriş kabuğu kapatıldı (`allow_login_shell=false`); 11. işte doğrulandı, testlere eklendi.

Ayrıca bir işten sonraki kota okuması, geçici bir ağ hatası yüzünden bir kez "okunamadı" döndü. relay sonucu bozmadan bunu gösterdi; birkaç saniye sonraki okuma çalıştı.

Kota dolu ve hata senaryoları gerçek Codex'le değil, sahte Codex ve sahte kota yanıtlarıyla denenir (otomatik testlerde var).

## Açık sorular

| Soru | Neden önemli |
|---|---|
| Kota dolunca `codex exec` hangi hata metnini ve çıkış kodunu veriyor? | Kesin sınıflandırma. Şimdilik kota yeniden okunuyor. |
| Model başına kota maliyeti ne? | Model tablosu ve uyarılar buna dayanıyor. Tek küçük işte %0–1; geçmişin ortalamasıyla izlenecek |
| Gizli dosya okuması teknik olarak engellenebilir mi? | Güvenlikte kalan tek önemli risk |
| `--ignore-user-config` eklentileri de kapatıyor mu; genel AGENTS.md, hafıza ve hook'lar etkiliyor mu? | Yalıtımın tamamlanması. Projedeki AGENTS.md'nin uygulandığı gözlendi |
| `app-server` arayüzü Codex sürümleri arasında değişirse ne olur? | `durum.mjs` kırılabilir; yedek yol "kota okunamadı" uyarısı |
| Codex'in yerel oturum kayıtları ne kadar saklanmalı? | Düzeltme turu için gerekli ama içerik barındırıyor |
| Skill açıklama bütçesi önerileri keser mi? | Deneme haftasında gözlenecek |

## Aşama 4: yazımdan sonra

**16.12.2026 sonuçları.** Kullanıcının izniyle üç fiil birer gerçek işle denendi. Her iş skill'in kendi akışından geçti: hazırlama, tarama, onay kartı (Codex'e gidecek tam metin önizlemede), arka planda gönderim, denetim, sonuç kartı ve karar kaydı. Model ve düzey katalogdaki başlangıç tablosundan geldi. Üç iş de tamamlandı ve raporlar şemaya uydu. Deneme deposunu kullanan iki işte AGENTS.md kuralına uyuldu: özet "DEPO" ile başladı. Üç iş toplam yaklaşık 5 dakika sürdü. 5 saatlik kota %0'dan %5'e, haftalık kota %5'ten %6'ya çıktı; 5 saatlik artışın 4 puanı web araması yapan araştır işinden geldi.

- [x] Her fiil bir kez gerçek ama küçük bir işle denenir:
  - **yaptır** (luna · low, proje klasörü, kayıt yok): `src/hesap.js` ve testi `islemler` adıyla taşındı; içe aktarma yolu ve README güncellendi. İş 29 sn sürdü, kota değişmedi. Kabul kriterleri 5/5; testler Claude'un çalıştırmasında da geçti (2/2). Fark beş yolu doğru gösterdi (2 silinen, 2 eklenen, README); kapsam dışı değişiklik yoktu. Codex dosyaları `git mv` yerine `mv` ile taşıdı, staged alanına dokunmadı. Sonuç kartında "Geri al" seçildi: kayıtsız geri alma 3 dosyayı son commit'e döndürdü, 2 yeni dosyayı sildi ve depo temiz kaldı.
  - **danış** (astra · high, yazma yok): Claude depoya commit'lenmemiş küçük bir değişiklik ekledi: bölme fonksiyonu ve tek bir test. Sıfıra bölme bilerek açık bırakıldı ve görev metninde anılmadı. Codex 38 sn'de iki bulgu getirdi: sıfıra bölmenin tanımsız davranışı (orta; `bol(1, 0)` → Infinity, `bol(0, 0)` → NaN) ve testin yalnızca kolay durumu kapsaması (düşük). İkisi de denetimde doğrulandı, ayrışılan nokta olmadı. Codex dosya değiştirmedi. Kota: 5 saatlik %0 → %1.
  - **araştır** (sol · high, web araması açık, boş klasör): soru, zsh'nin hangi başlangıç dosyalarını hangi durumda okuduğuydu (giriş kabuğu, etkileşimli kabuk, `zsh -c`). İş 3 dk 48 sn sürdü. Codex komut çalıştırmadı; 5 arama sorgusu gönderdi, 4 sayfa açtı ve 7 sayfa içi arama yaptı. Sorguların hepsi genel terimlerdi. 9 kaynak gösterdi, hepsi resmi: zsh 5.9.2 kılavuzu ve sürüm etiketli kaynak kodu. Claude iddiaları kılavuzla karşılaştırdı ve yerel zsh 5.9'da geçici başlangıç dosyalarıyla 12 kez denedi. Başlangıç sırası, `-f`, `-d`, `-p` ve ZDOTDIR davranışı tuttu. Codex'in orta önemli bulgusu da doğrulandı: kılavuzun RCS cümlesi "set" diyor ama davranış tersi. Doğrulanmayanlar kaynak kod satır numaraları ve derleme ayrıntılarıydı. Bu iş öbür ikisinden çok daha pahalıydı: girdi 781.155 token (696.867'si önbellekten; yaptır ve danış işlerinde yaklaşık 68 bin), çıktı 8.035, akıl yürütme 1.909; 5 saatlik kota %1 → %5. Sonuç, skill'in güvenlik notunu da netleştirdi: Codex'in komutlarındaki `zsh -c`, `/etc/zshenv`'i (varsa) ve `~/.zshenv`'i okur.
- [x] Hata senaryoları sahte Codex ile tekrarlanır: `npm test` 42/42.
- [x] Tetikleme değerlendirmesi: [evals/tetikleme.json](../evals/tetikleme.json)'daki 20 örnek, skill-creator'ın açıklama değerlendirme araçlarıyla çalıştırılır. Örneklerin 10'unda skill tetiklenmeli, 10'unda tetiklenmemeli. Açıklama gerekirse iyileştirilir.

  **Son sonuç (16.12.2026, yeni açıklamayla): 16/20, kabul ölçütü karşılandı.** Açık isteklerin hepsi, yani Codex'in ya da skill'in adının geçtiği altı istek, 3/3 tetiklendi. Tetiklenmemesi gereken 10 örneğin hepsinde skill hiç seçilmedi (0/3). Codex'in anılmadığı dört istek (1, 2, 3 ve 8) 0/3 kaldı. Bunlar kendiliğinden öneri durumlarıdır: araç yalnızca ilk hamleye baktığı için Claude'un önce dosyalara bakıp sonra Codex'i önermesini göremez. Bu durumlar deneme haftasında gözlenir (Aşama 5). Örnekler sırayla çalıştı; 60 oturum 367 sn sürdü.

  **Açıklama değişikliği (kullanıcının onayıyla).** Eski açıklama skill'in ayarlarından söz etmiyordu ve Codex'in anılmadığı durumları genel bir ifadeyle anlatıyordu ("bağımsız, doğrulanabilir ve devretmeye değer belirgin bir iş"). Yeni açıklama ayarları anıyor ve bu durumları somut yazıyor: 10+ dosyada tekrarlı değişiklik, uzun kaynaklı web araştırması, Claude'un planına ya da değişikliğine ikinci göz. "Önce sorarak kullan" yerine "işe başlamadan yükle; Codex'e göndermeden önce skill sorar" yazıldı; onay kartı değişmedi. Ayar isteği 0/3'ten 3/3'e çıktı; diğer 19 örneğin sonucu değişmedi. Yeni açıklama 404 karakter.

  **Eski açıklamayla sıralı ölçüm: 15/20, ölçüt karşılanmadı.** Her örnek üç kez, Opus 5.5 ile ve bu makinedeki gerçek Claude Code kurulumuyla (diğer skill'ler ve araçlar dahil) çalıştırıldı; örnekler sırayla çalıştı, 60 oturum 462 sn sürdü. Tetiklenmemesi gereken 10 örneğin hepsinde skill hiç seçilmedi (0/3); yanlış öneri yok. Codex'in adının geçtiği beş istek (iş verme, danışma, kota, model, inceleme) 3/3 tetiklendi. Kalan beşi hiç tetiklenmedi (0/3): Codex'in anılmadığı dört istek (40 ve 60 dosyalık mekanik değişiklik, kaynaklı hata araştırması, Claude'un yazdığı plana ikinci göz) ve skill'in ayarlarını değiştirme isteği.

  Araç yalnızca Claude'un ilk hamlesine bakar: ilk hamle skill'i açmaksa tetiklendi sayar. Önce soru sormak, dosyalara bakmak ya da başka bir araç kullanmak kaçırma sayılır. Codex'in anılmadığı isteklerde Claude'un sonradan Codex'i önerip önermeyeceğini araç göremez.

  **Paralel ölçüm sorunu.** İlk ölçüm 5 paralel oturumla yapıldı ve 10/20 çıktı; tetiklenmesi gerekenlerin hiçbiri geçmedi. Araç, paralel çalışan her oturum için skill'in bir kopyasını aynı klasöre koyar. Claude aynı açıklamalı birkaç kopya görür ve başka bir kopyayı seçerse bu kaçırma sayılır. Sıralı ölçüm bunu doğruladı: Codex'in adının geçtiği beş istek paralelde 0/3 ya da 1/3, sırayla 3/3 tetiklendi. Bu yüzden tetikleme sırayla ölçülür (`--num-workers 1`).

  **Tanı (3 istek, sırayla).** Kaçan üç istek birer kez daha çalıştırıldı; her oturum skill'in yalnızca kendi kopyasını gördü. "codex'e danışalım" isteğinde Claude ilk hamlede skill'i açtı. Skill'in ayarını değiştirme isteğinde ve 40 dosyalık dönüşüm isteğinde ilk hamle terminal komutu oldu: Claude işi kendisi yapmaya başladı. Hiçbirinde önce soru sormadı; açıklamanın son cümlesinin ("önce sorarak kullan") Claude'u soru sormaya yönelttiği tahmini doğrulanmadı.

  İlk deneme, komut satırı aracının oturumu süresini doldurduğu için modele ulaşmadan durmuştu. Oturum yenilendikten sonra iki örnekli bir ön deneme hattı doğruladı. Çalıştırırken alınan önlemler:
  - Araç, geçici komut dosyasını bulduğu ilk `.claude/` klasörüne yazar. Kendi klasöründen çalışınca bu klasör ev klasöründeki `~/.claude/commands/` olur ve dosya çalışma boyunca bütün oturumlarda görünür. Bu yüzden araç, kendi `.claude/` klasörü olan geçici bir deneme klasöründen çalıştırılır.
  - Çağrılara `--no-session-persistence` eklenir; oturumlar Claude Code geçmişine kaydedilmez.
  - Oturumlar `~/.claude/projects/` altında deneme klasörü için boş bir klasör açar; iş bitince silinir.
  - Örnekler sırayla çalıştırılır (`--num-workers 1`).
  - Oturumlar Claude Code ayarlarındaki izin modunu kullanır; izin sormayan bir modda araçlar onaysız çalışabilir. Araç, Skill ve Read dışındaki ilk araç çağrısında oturumu araç çalışmadan durdurur; bu davranış korunmalıdır.

Kabul ölçütü: açık isteklerin hepsinde skill tetiklenir; tetiklenmemesi gereken örneklerde yanlış öneri olmaz.

Denemelerden çıkan düzeltmeler:

1. Yama dosyasında Codex'in yeni oluşturduğu dosyaların başlıkları mutlak yolla yazılıyordu (`a/<mutlak yol>/src/islemler.js`). Kayıtlı işte yedekten gelen dosyalarda da durum aynıydı. Yerel yol yamaya giriyordu ve yama `git apply` ile uygulanamıyordu. Başlıklar artık deponun köküne göre yazılıyor. Testler eklendi; düzeltme olmadan iki test kırılıyor. Gerçek işin yaması da `git apply -R --check`'ten geçti.
2. Web araması kaydı eksikti. Codex'in olaylarındaki `query` alanı bir görüntü metnidir: birden çok sorgulu aramada yalnızca ilk sorguyu gösterip "..." ekler, ayrıntısız sayfa işlemlerinde boş kalır. relay bu alanı kaydettiği için araştır işindeki 5 sorgudan 3'ü listede görünmüyordu ve 3 satır boştu. relay artık sorguların hepsini `action.queries`'ten alıyor, boş öğeleri atlıyor ve sorgulardaki sırları örtüyor. SKILL.md de denetimde bu listeye bakmayı söylüyor. Test eklendi; düzeltme olmadan test kırılıyor.

## Aşama 5: kurulum

Skill kullanıcı düzeyinde kurulur ve Claude ilk günden kendiliğinden önerebilir; her iş yine onay kartıyla gider. Kurulumun her adımı ayrıca onaylanır. Deneme haftasında önerilerin sıklığı ve isabeti gözlenir. Codex'in anılmadığı işlerde (10+ dosyada değişiklik, uzun araştırma, Claude'un planına ikinci göz) Claude'un Codex'i önerip önermediği de gözlenir; tetikleme aracı yalnızca ilk hamleye baktığı için bunu ölçemez. Codex'in oturum kayıtlarının saklanması ve açıklama bütçesi soruları da bu haftada cevaplanır. Başlangıç değerleri (eşikler, süreler, model tablosu) gözden geçirilir.
