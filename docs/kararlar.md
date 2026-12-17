# Alınan kararlar

Tasarım aşamasında 14 karar alındı ve hepsi onaylandı (16.12.2026). Aynı gün kullanıcının ek kararlarıyla 10., 11. ve 13. karar değişti; 15, 16, 17 ve 18 numaralı kararlar eklendi. Yazım sırasında tasarımdan sapılan ya da tasarıma eklenen noktalar ikinci tabloda. İkinci sürüme bırakılanlar en sonda.

## Tasarım kararları

| # | Karar | Gerekçe |
|---|---|---|
| 1 | Adı `codex-agent`, komutu `/codex-agent` | Kullanıcı seçti |
| 2 | Üç fiil: yaptır, araştır, danış. Ek komutlar: durum, modeller, ayarlar | Altı ayrı mod adı akılda kalmıyordu. Fiili kullanıcı söylemek zorunda değil, Claude seçer. |
| 3 | Kendiliğinden öneri yalnızca belirgin durumlarda ya da kullanıcı istediğinde | Rahatsız etmeden fayda sağlamak: sık ve zayıf öneriler skill'i kapattırır |
| 4 | Aynı iş için bir kez sorar; aynı oturumda farklı bir iş için yeniden önerebilir; "bu oturumda Codex önerme" denince susar | Farklı işler için öneri değerli; aynı işte tekrar sormak rahatsız eder |
| 5 | Kota eşikleri: %70'te uyarı, %90'da durma | Kota bitmeden önce hafif modele geçme fırsatı; sınırda bir işin yarıda kalmaması |
| 6 | Kota dolunca her seferinde sorar, sessizce başka bir yola geçmez; istenirse "sormadan Claude yapsın" varsayılanı açılır | Kontrol kullanıcıda kalır |
| 7 | Limit sıfırlama hakkını skill kullanmaz; kullanıcı isterse Codex'in kendi arayüzünden kullanır | Sınırlı ve geri alınamaz bir hesap işlemi |
| 8 | Codex'in ayar dosyası (`~/.codex/config.toml`) değiştirilmez; her işte model ve düzey açıkça verilir | Kullanıcının kişisel Codex varsayılanları (eski bir model olabilir) devredilen işe sızmasın; skill seçimini her seferinde açıkça yapar |
| 9 | Codex, kullanıcının Codex ayarları olmadan çalışır (`--ignore-user-config`); bağlantılar, eklentiler ve internet kapalı | Kişisel ayarlarda yazma izni, internet, MCP bağlantıları ve eklentiler açık olabilir; devredilen iş bunlara erişmemeli |
| 10 | Proje kodu Codex'e gönderilebilir; skill kurum iznini her işte sormaz. Sır, kişisel veri ve üretim verisi hiçbir durumda gönderilmez | Gönderim izni kurumun kararıdır ve skill'in dışında verilir; her işte sormak yalnızca sürtünme yaratır. Codex'in okuduğu her dosya sağlayıcıya gittiği için yasaklar değişmez. |
| 11 | İlk sürümde worktree yok; yazma işleri proje klasöründe ya da çıktı klasöründe yapılır. Geri alma kaydı için 17. karar | Worktree'nin beş pratik sorunu var: eski kod üzerinde çalışma, eksik bağımlılıklar, hook'ların çalışması, arkada kalan klasörler ve git deposu şartı. Git kaydı yerel bir denemede doğrulandı. |
| 12 | Denetimin derinliğini hatanın bedeli belirler; denetim kod dışındaki işleri de kapsar | Kod dışı işler de güvence ister; her şeyi satır satır okumak token tasarrufunu siler |
| 13 | Kurulum her yerde (kullanıcı düzeyinde). Claude ilk günden belirgin durumlarda kendisi önerir ve kullanıcı evet derse işi hazırlar; kullanıcının her seferinde komut yazması gerekmez | Kullanıcı her seferinde komut yazmak istemedi. Kontrol yine kullanıcıda: hiçbir iş onay kartı olmadan gitmez. İlk karar "ilk hafta yalnızca kullanıcı çağırınca" idi. |
| 14 | Başlangıç değerleri: iş üst süresi 30/20/15 dakika (yaptır/araştır/danış), iş klasörü 7 gün, büyük çıktı eşiği 400 satır ya da 20 dosya | Kullanımla ayarlanacak ilk değerler; hepsi `ayarlar.json`'dan değişir |
| 15 | Standart düzeyler low, medium, high ve xhigh; Claude düzeyi işe göre bunlardan önerir. max ve ultra yalnızca kullanıcı isterse | Düzey işin zorluğuna göre değişir ve bunu Claude değerlendirir; en pahalı iki düzey bilinçli bir tercih olsun. ultra'nın Codex'te nasıl çalıştığı henüz doğrulanmadı. |
| 16 | Tam erişim (sandbox yok, internet açık) duruma göre kullanılabilir: Claude gerekçesiyle önerir ya da kullanıcı ister; her turda onayı kullanıcı verir. Sabit kurallar tam erişimde de geçerli: commit ve push yok, gizli dosya okuma yok, üretim bağlantısı yok | Bazı işler sandbox'ta yapılamaz (çalışma klasörü dışına yazan derleme ve test araçları, simülatörler). "Hiçbir zaman" yerine bilinçli ve işe özel bir onay. Commit ve push yasağının tam erişimde de sürmesi ayrıca onaylandı. Kalan risk: klasör dışı değişiklikler izlenmez ve geri alınamaz; dikkat edilecek komutlar sonradan listelenir. |
| 17 | Geri alma kaydı varsayılan olarak alınmaz; kullanıcı isterse ya da Claude gerekli görürse alınır ve kartta görünür. Kayıt yokken yalnızca dosya listesi tutulur, geri alma kısmidir: yeni dosyalar silinir, git deposunda iş öncesinde temiz olan dosyalar son commit'e döner | Her iş kayıt gerektirmiyor. Ölçüm (deneme klasörleri, bir Mac): git deposunda kayıt 0,1 saniye ve 1 MB'tan az; git dışı klasörde klasörün kopyası, 60 MB'lık klasörde 0,9 saniye ve 60 MB, 190 MB'lık klasörde 1,4 saniye ve 190 MB, 7 gün saklanıyor. Dosya listesi kopya almadan denetimin neyin değiştiğini görmesini sağlar. Kapsamda kaydedilmemiş dosya varsa Claude kaydı önerir. |
| 18 | İnternet ve web araması duruma göre açılır: Claude önerir ya da kullanıcı ister, kartta görünür. Web araması her fiilde açılabilir (araştır'da varsayılan açık); internet yalnızca yazan işlerde | Bazı danışma ve yaptırma işleri güncel doküman ya da sürüm notu ister. Web araması açıkken arama sorgularına kod parçası ve şirket içi ad yazılmaz. |

## Yazım sırasında verilen kararlar

| Konu | Tasarımda | Uygulamada | Neden |
|---|---|---|---|
| relay'in arayüzü | Tek çağrı: görev metni standart girdiden | Alt komutlar: `hazirla`, `tara`, `calistir`, `karar`, `durdur`, `vazgec` | Tarama ve onay kartı gönderimden önce yapılabilsin; gönderilen metin kartta gösterilenle aynı olsun (özet karşılaştırması) |
| Ortak kod | Üç script | Üç script ve ortak yardımcılar (`ortak.mjs`) | Kota, katalog, tarama, kilit ve iş kaydı üç script'te de gerekiyor |
| Testler ve değerlendirmeler | Skill klasöründe `evals/` | Depo kökünde `tests/` ve `evals/` | Kurulan klasör yalnızca çalışmak için gerekenleri taşısın |
| Rapor şeması | Rapor alanları | Katı JSON şeması (`rapor-semasi.json`); her kanıtın türü, açıklaması ve referansı var | Denetim kanıtın yerine (komut, URL, dosya:satır) doğrudan gidebilsin |
| araştır işinin klasörü | Proje klasörü | Proje verilmezse boş bir klasör | Araştırma için yerel dosya okumak gerekmiyorsa Codex hiçbir dosya görmesin |
| Geri alma | İşin bütün değişiklikleri | Bütün değişiklikler ya da yalnızca seçilen yollar (`--yol`) | Kapsam dışı değişiklikleri tek tek geri alabilmek |
| Kayıtsız işte fark | — | Git deposunda iş öncesinde değişmiş dosyalar farka karışmaz, listeyle karşılaştırılır (`onceden_degismisti`); staged alanından çıkan dosya yeni dosya sayılmaz | Kullanıcının kaydedilmemiş işi Codex'inkiyle karışmasın ve geri almada silinmesin |
| Gönderilmeyen iş | — | `vazgec` komutu | Vazgeçilen ya da ayarı değişen iş açık kalmasın |
| Yarım kalan iş | — | `durdur`, relay'i ölmüş işi kapatır ve kilidi bırakır | Oturum kapanırsa iş "çalışıyor" görünmeye devam etmesin |
| Veri klasörü | `~/.claude/codex-agent/` | Aynı yer, yalnızca kullanıcıya açık (0700) | İş klasörlerinde görev metinleri, dosya listeleri ve kayıt istendiyse proje dosyalarının yedekleri durur |
| İç adres taraması | — | `ic_alanlar` ayarı (varsayılan boş) | Kurumun iç alan adları kişiye ve kuruma göre değişir; skill'e gömülmez |
| Fast katmanı | Fast seçeneği | `hizli_katman_degeri` ayarı (varsayılan `fast`) | Codex 0.167.2 `fast` değerini kabul etti (16.12.2026 denemesi); değer Codex sürümleriyle değişirse ayardan düzeltilebilsin |
| Model adları | Model tablosu | Aile adları; güncel model her seferinde katalogdan | Model adları sık değişiyor |
| Tam erişime geçiş | — | Düzeltme turunda `--tam-erisim`; görev metnine tam erişim kuralları eklenir, onay yine tura özel | Sandbox engeline takılan iş, Codex'in oturum bağlamını kaybetmeden sürsün |
| Dikkat edilecek komutlar | — | `riskli_komutlar`: git yazma, yayın, uzak erişim, bulut ya da veritabanı istemcisi, sistem değişikliği ve parola yöneticisi komutları listelenir, engellenmez | Tam erişimde sandbox yok; kullanıcı neye bakacağını bilmeli. Kabuk sarmalayıcısı açılır ve yalnızca komut konumuna bakılır; arama kalıpları yanlış alarm vermez. |
| Giriş kabuğu | — | `-c allow_login_shell=false`: Codex komutları giriş kabuğu olmadan çalıştırır (`zsh -c`) | Codex'in varsayılanı giriş kabuğu (`zsh -lc`); giriş kabuğu `~/.zprofile` ve `~/.zlogin`'i okuyup temizlenen ortamı geri dolduruyordu. Aşama 2'de görüldü, ayar 16.12.2026'da gerçek denemeyle doğrulandı |

## İkinci sürüm adayları

- **Worktree.** Codex büyük bir değişiklik yaparken aynı projede çalışmaya devam etmek ya da aynı projede paralel yazma işleri için.
- **Kota sıfırlanınca hatırlatma** ya da bekleyen işi gönderme.
- **Oturum başında öneri hatırlatması** yapan bir hook.
- **Ekip için plugin**, kurumun güvenlik onayından sonra.
- **Claude'un kendi kullanım durumunu da hesaba katan seçim.** Örneğin Claude'un kotası azken devretmeyi daha sık önermek.

Açık sorular, gerçek denemelerle cevaplanacakları için [test planında](test-plani.md).
