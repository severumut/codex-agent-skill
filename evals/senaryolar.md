# Senaryolar

Bu senaryolar sahte Codex ile otomatik testlerde çalışır; gerçek Codex'e ve ağa gidilmez. Çalıştırmak için: `npm test`.

## Kota

| Senaryo | Beklenen | Test |
|---|---|---|
| Kota %90 ve üstü | Gönderilmez (çıkış 3, `kota_esigi`); `--kota-onayli` ile gider | akis: "kota kapıları" |
| Limit dolu | `--kota-onayli` ile de gönderilmez (`kota_dolu`) | akis: "kota kapıları" |
| Kota okunamadı | Gönderilmez (`kota_okunamadi`); onayla gider | akis: "kota kapıları" |
| İş ortasında kota biter | `hata.tur: kota_doldu`; yapılanlar raporlanır | akis: "hata türleri" |
| Kota metni | "5 saatlik %a · haftalık %b" | tarayici: "kota metni" |

## Kurulum ve hatalar

| Senaryo | Beklenen | Test |
|---|---|---|
| Codex kurulu değil | Gönderilmez (çıkış 127); kurulum komutu | akis: "codex bulunamazsa gönderilmez" |
| Codex'e giriş yok | `durum --kontrol` sorunu ve `codex login` çözümünü gösterir | akis: "durum.mjs" |
| Model bulunamadı | `hata.tur: model_hatasi` | akis: "hata türleri" |
| Rapor şemaya uymuyor | `rapor_hatasi`; etiket "doğrulanmadı" | akis: "hata türleri" |
| Zaman aşımı | Codex durdurulur (çıkış 124) | akis: "zaman aşımı" |
| Kullanıcı durdurur | Çıkış 143; ilerleme `durum --is` ile görülür | akis: "çalışan işi durdur" |
| relay yarıda ölür | İş "yarım kaldı" görünür; `durdur` kapatır, kilidi bırakır | akis: "relay'i yarıda ölen iş" |
| Kullanım hataları | Çıkış 2, açıklayıcı hata | akis: "hazirla kullanım hataları" |

## Güvenlik

| Senaryo | Beklenen | Test |
|---|---|---|
| Görev metninde sır | Gönderilmez (`sir_bulundu`); onayla da aşılmaz | akis: "gönderim kapıları"; tarayici |
| Görev metninde kişisel veri ya da iç adres | Onay ister (`onay_gerekli`); `--uyarilar-onayli` ile gider | akis: "gönderim kapıları"; tarayici |
| Taramadan sonra değişen metin | Gönderilmez (`onizleme_degisti`) | akis: "gönderim kapıları" |
| Ortamdaki sırlar | Codex'in ortamına geçmez | akis: "danış işi" |
| Kabuk profilindeki değişkenler | Codex giriş kabuğu açmaz (`allow_login_shell=false`), `~/.zprofile` ve `~/.zlogin` okunmaz; düzeltme turunda ve tam erişimde de | akis: "danış işi", "düzeltme turları", "tam erişim: ayrı onay" |
| Hesap e-postası ve kimliği | Hiçbir çıktıda görünmez | akis: "danış işi", "durum.mjs" |
| Geçmiş dosyası | Görev metni tutulmaz | akis: "danış işi" |
| Codex gizli dosyaya erişir | Uyarı (`gizli_dosya_erisimi`) | akis: "hata türleri" |
| Codex gizli dosyaları aramadan çıkarır (`rg -g '!**/.env'`, `--exclude=.env`, `find ! -name .env`) | Uyarı yok; yanındaki gerçek erişim yine işaretlenir | tarayici: "aramadan çıkarılan gizli dosya" |
| Sandbox bir komutu engeller | `engeller` alanı | akis: "hata türleri" |
| Tam erişimli iş onaysız çalıştırılır | Gönderilmez (`tam_erisim_onayi_gerekli`); `--tam-erisim-onayli` ile `-s danger-full-access` gider; düzeltme turunda yeniden onay | akis: "tam erişim" |
| Okuma işinde tam erişim | Kullanım hatası (çıkış 2) | akis: "tam erişim" |
| Düzeltme turunda tam erişime geçiş | Aynı oturumdan `danger-full-access` ile sürer; onay gerekir; vazgeçilirse eski hal | akis: "tam erişim düzeltme turunda" |
| Codex dikkat edilecek bir komut çalıştırır | `riskli_komutlar` ve uyarı; arama kalıpları ve here-doc metni sayılmaz | akis: "dikkat edilecek komutlar"; tarayici: "dikkat edilecek komutlar" |
| Rapora sır sızar | Sır gizlenir, anahtar adı kalır | akis: "hata türleri"; tarayici |
| Veri klasörü izinleri | Yalnızca kullanıcıya açık (0700) | anlik: "veri klasörü" |

## Yazma, fark ve geri alma

| Senaryo | Beklenen | Test |
|---|---|---|
| Kayıtsız iş, git deposu (varsayılan) | Dosya kopyalanmaz, `.git`'e nesne yazılmaz; geri almada yeni dosyalar silinir, temiz dosyalar HEAD'e döner; izlenmeyen dosyadaki değişiklik `geri_alinamaz: kayit_yok` | anlik: "kayıtsız git: dosya kopyalamaz…"; akis: "proje klasöründe kayıtsız yazma" |
| Kayıtsız iş, kapsamda kaydedilmemiş dosya | Hazırlıkta uyarı ve kart satırı; önceden değişmiş dosya `onceden_degismisti`, yamaya girmez, geri almada silinmez; kullanıcının sildiği dosyayı Codex yazarsa geri alınır; staged alanından çıkan dosya silinmez (`index_degisti`) | anlik: "kayıtsız git: kullanıcının kaydedilmemiş işi…"; akis: "proje klasöründe kayıtsız yazma" |
| Kayıtsız iş, git dışı klasör | Dosya listesi (`liste`); geri almada yalnızca yeni dosyalar silinir; kart bunu söyler | anlik: "kayıtsız, git dışı"; akis: "çıktı klasörü ve git olmayan proje" |
| Kayıtlı iş: kullanıcının kaydedilmemiş, staged ve izlenmeyen değişiklikleri | Korunur; geri alma yalnızca Codex'inkileri, tam olarak geri alır | anlik: "git kaydı: …"; akis: "proje klasöründe kayıtlı yazma" |
| Kayıtlı iş, git olmayan klasör ya da commit'siz depo | Klasörün kopyası; dosya sayısı ve boyut uyarıda | anlik: "kopya kaydı", "henüz commit'i olmayan depo" |
| Yama dosyası | Yollar köke göre; yeni dosyaların ve yedekten gelen dosyaların başlığında da yerel mutlak yol yok; yama geriye uygulanabilir (`git apply -R --check`) | anlik: "git kaydı: …", "kayıtsız git: dosya kopyalamaz…" |
| Düzeltme turunda `--kayit` | Kullanım hatası (çıkış 2); ilk turdaki seçim geçerli | akis: "düzeltme turları" |
| Çalışma klasörü alt klasör | Dışarıdaki değişiklik yalnızca bildirilir | anlik: "git modu: çalışma klasörü alt klasörse…" |
| Kapsam dışı değişiklik | `kapsam_disi`; seçili yolu geri alma | akis: "proje klasöründe kayıtlı yazma"; anlik: "yalnızca seçilen yollar" |
| Aynı projede ikinci yazma işi | Gönderilmez (`kilitli`) | akis: "aynı projede ikinci yazma işi" |
| Çıktı klasörü | Yazılanlar listelenir; geri almada klasör kaldırılır; `--kayit` uyarıyla yok sayılır | anlik: "çıktı modu"; akis: "çıktı klasörü", "proje klasöründe kayıtsız yazma" |
| Çalışan işte geri alma | Reddedilir | anlik: "çalışan işte geri alma" |

## Akış

| Senaryo | Beklenen | Test |
|---|---|---|
| danış işi | Kart, gönderilen metin, argümanlar (`--ignore-user-config`, model, düzey, şema) | akis: "danış işi" |
| araştır, proje verilmeden | Boş klasör, web araması açık | akis: "araştır" |
| danış ya da yaptır işinde web araması | `--web live` ile açılır, kartta görünür; görev metnine sorgu kuralı eklenir; kapalıyken "Web araması kullanma." | akis: "web araması her fiilde açılabilir" |
| Web araması kaydı | Çok sorgulu aramada sorguların hepsi listelenir (Codex'in `query` alanı ilk sorguyu kısaltır); boş öğe atlanır; sorgulardaki sırlar örtülür | akis: "araştır" |
| Düzeltme turları | `resume` ile gider; 2 turdan sonra reddedilir | akis: "düzeltme turları" |
| Vazgeç | İlk tur kapanır; düzeltme turu silinir | akis: "vazgeç" |
| max ya da ultra düzeyi | Uyarı: yalnızca kullanıcı isterse; low–xhigh için uyarı yok | akis: "düzeyler" |
| durum komutları | Kontrol, kota, katalog, işler, geçmiş, kalibrasyon | akis: "durum.mjs" |
