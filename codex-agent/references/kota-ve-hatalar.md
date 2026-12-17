# Kota ve hatalar

## Kota

Kota, `codex app-server`'ın hesap okuma çağrısıyla okunur; okumak kotadan harcamaz. relay her gönderimden önce (`tara`, `calistir`) ve sonra okur. Birden çok pencere varsa (5 saatlik, haftalık) en yüksek olanı esas alınır.

| Kullanım | `kota.seviye` | Davranış |
|---|---|---|
| %70'in altı | `normal` | Normal akış |
| %70–90 | `uyari` | Onay kartında uyarı ve bir basamak hafif model önerisi |
| %90 ve üstü | `dur` | Gönderilmez; seçenek kartı gösterilir |
| Limit dolu | `dolu` | Gönderilmez, relay de reddeder; seçenek kartı gösterilir |
| Okunamadı | `okunamadi` | "Kota okunamadı" uyarısı; kullanıcı isterse `calistir --kota-onayli` |

Eşikler `ayarlar.json`'daki `esik_uyari` ve `esik_dur` değerleridir.

### Seçenek kartı (%90 ve üstü)

- **Bekle.** Sayaç sıfırlanınca iş gönderilebilir; saat `kota.acilis_yerel`'de. Skill kendiliğinden göndermez: kullanıcı o saatten sonra yeniden ister. İş kaydı 7 gün durur; aynı `--is` ile `tara`, kart ve `calistir` yapılır.
- **Claude yapsın.** İş Codex olmadan devam eder; senin kullanımından harcanır. Çalıştırılmamış işi `relay.mjs vazgec` ile kapat.
- **Hafif modelle dene.** Kalan az kota küçük bir işe yetebilir. Önce `vazgec`, sonra daha hafif model ve düzeyle `hazirla`, `tara`, kart ve `calistir --kota-onayli`. Limit doluysa (`dolu`) bu seçeneği gösterme.

Kartta iki bilgi daha yer alır:

- Limit sıfırlama hakkı: `durum.mjs --kota` → `sifirlama_hakki` doluysa hesapta bu hak vardır. Skill bunu kullanmaz; kullanıcı isterse Codex'in kendi arayüzünden kullanır.
- Kalıcı çözümler: ek kredi, API anahtarı ya da başka bir sağlayıcı kullanıcının ya da hesap yöneticisinin kararıdır. Sormadan önerme ve hiçbirine geçme.

`ayarlar.json`'da `kota_dolunca: "claude_yapsin"` ise kart göstermeden işi sen yap ve bunu kullanıcıya söyle.

### İş ortasında kota biterse

Bu durumda `hata.tur` değeri `kota_doldu` olur. Codex durur ama yaptıkları kalır. Neyin bittiğini ve neyin kaldığını `fark`'tan ve varsa rapordan çıkarıp söyle. Kalanı ya sen tamamlarsın ya da sayaç açılınca düzeltme turuyla aynı oturumdan devam edilir.

## Gönderilmeyen işler (çıkış 3)

| `neden` | Anlamı | Ne yaparsın |
|---|---|---|
| `sir_bulundu` | Görev metninde sır kalıbı var | Metni düzelt, yeniden `tara`. Aşılmaz. |
| `onay_gerekli` | Kişisel veri ya da iç adres bulgusu | Maskele ve yeniden tara; kullanıcı açıkça isterse `--uyarilar-onayli` |
| `tam_erisim_onayi_gerekli` | Tam erişimli iş, kullanıcının bu tur için onayı olmadan çalıştırıldı | Kartı göster; **Tam erişimle gönder** gelirse `--tam-erisim-onayli` ile çalıştır |
| `onizleme_degisti` | Taramadan sonra görev metni değişmiş | Yeniden `tara`, kartı yeniden göster |
| `kota_esigi`, `kota_dolu` | Kota %90 ve üstü ya da dolu | Seçenek kartı |
| `kota_okunamadi` | Kota okunamadı | Kullanıcıya söyle; isterse `--kota-onayli` |
| `kilitli` | Projede başka bir yazma işi çalışıyor | O işin bitmesini bekle (`durum.mjs --isler`) |
| `anlik_kayit_hatasi` | Çalışma klasörünün kaydı ya da dosya listesi alınamadı (çok büyük, okunamıyor) | Daha dar bir klasör ya da çıktı klasörü; kayıt istendiyse kayıtsız gönderme seçeneği |
| `codex_yok` (çıkış 127), `codex_calismiyor` | Codex CLI bulunamadı ya da çalışmadı | Kurulumu kullanıcı yapar: `npm install -g @openai/codex` |

## Hata türleri (`hata.tur`)

| Tür | Nasıl anlaşılır | Ne yaparsın |
|---|---|---|
| `codex_yok` | Codex başlatılamadı | Kurulum komutunu söyle |
| `giris_yok` | Yetki hatası | Kullanıcı bir terminalde `codex login` çalıştırır |
| `kota_doldu` | İşten sonra kota dolu ya da hata metni limitten söz ediyor | Yukarıdaki "İş ortasında kota biterse" |
| `model_hatasi` | Model yok ya da kalkmış | `durum.mjs --katalog --yenile`; aynı ailenin güncel modelini öner |
| `zaman_asimi` | Üst süre doldu (çıkış 124) | Kısmi sonucu (`fark`, rapor) göster; devam mı devralma mı, sor |
| `durduruldu` | Kullanıcı ya da sinyal durdurdu (çıkış 143) | Yapılanı göster; geri almak gerekiyorsa sor |
| `sema_hatasi` | Codex rapor şemasını kabul etmedi | Kullanıcıya bildir; skill kurulumu eksik ya da Codex sürümü uyumsuz olabilir |
| `codex_hatasi` | Diğer hatalar | `hata.mesajlar` ve `hata.stderr_son`'u göster (sırlar gizlenmiş) |

Kota dolunca `codex exec`'in verdiği hata metni kesin bilinmiyor. Bu yüzden relay başarısız bir işten sonra kotayı yeniden okur ve sınıflandırmayı ona göre yapar.

## Uyarılar

| Alan | Anlamı | Ne yaparsın |
|---|---|---|
| `rapor_hatasi` | Son mesaj şemaya uymuyor | Bir kez düzeltme turu; olmazsa "doğrulanmadı" etiketi |
| `engeller` (`ag_engeli`, `yazma_engeli`) | Sandbox bir komutu engelledi | Nedenini söyle; izin gerekiyorsa sor (ör. `--internet` ile yeni iş). Engel çalışma klasörü dışına yazmaktan geliyorsa tam erişimi önerebilirsin (`guvenlik.md` → "Tam erişim") |
| `riskli_komutlar` | Dikkat edilecek komutlar çalıştı: `git_yazma`, `yayin`, `uzak_erisim`, `bulut_veritabani`, `sistem_degisikligi`, `gizli_bilgi` | Kullanıcıya listele. Push, yayın ya da uzak bir değişiklik varsa etkisini birlikte kontrol edin |
| `web_aramalari` | Web araması açıktı: Codex'in gönderdiği sorgular, açtığı sayfalar ve sayfa içi aramalar (en çok 50; sorgulardaki sırlar örtülür) | Sorgularda kod parçası, şirket içi ad ya da kişisel veri varsa kullanıcıya söyle |
| `tam_erisim` | İş tam erişimle çalıştı; çalışma klasörü dışındaki değişiklikler izlenmedi | Raporun `yapilanlar` alanını ve komutları kullanıcıya göster |
| `fark.kapsam_disi` | İzinli desenler dışında değişiklik | Listele; `anlik.mjs geri-al --yol` ile geri almayı öner |
| `gizli_dosya_erisimi`, `fark.gizli_dosya_degisiklikleri` | Gizli dosya kalıbına uyan erişim ya da değişiklik | Güvenlik uyarısı (`guvenlik.md`); içeriğini okuma |
| `fark.head_degisti`, `fark.index_degisti` | Commit atılmış ya da staged alanı değişmiş | Kullanıcıya söyle; geri alma bunlara dokunmaz |
| `fark.geri_alinamaz_sayisi` | Geri alınamayacak değişiklik var: kayıt alınmadı (`kayit_yok`) ya da dosya yedeklenemedi | Geri almayı önerirken hangi dosyaların geri alınamayacağını söyle |
| `fark.degisiklikler[].onceden_degismisti` | Kayıtsız işte, iş öncesinde de kaydedilmemiş değişikliği olan dosya değişti | Codex'in payı ayrılamaz; dosyanın güncel hâlini oku (`denetim.md`) |
| `fark.calisma_klasoru_disi` | Çalışma klasörü dışında değişiklik | Codex'in değil başka bir sürecin olabilir; bildir |
| `fark.buyuk` | 400 satır ya da 20 dosya üstü | İlk incelemeyi alt ajana yaptır |

## Yarım kalan iş

`durum.mjs` bir işi `yarim_kaldi` gösteriyorsa relay beklenmedik biçimde sonlanmıştır (ör. oturum kapandı).

1. `node "$S/relay.mjs" durdur --is <id>`: geride çalışan bir Codex süreci varsa durdurur; yoksa işi "durduruldu" olarak kapatır (`kayit_kapatildi`). İki durumda da proje kilidi bırakılır.
2. `node "$S/anlik.mjs" fark --is <id>` yapılan değişiklikleri gösterir.
3. Kullanıcıya sor: değişiklikleri tutmak mı, geri almak mı (`geri-al`)? Kararı `relay.mjs karar` ile kaydet.
