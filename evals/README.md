# Değerlendirmeler

Tetikleme örnekleri 16.12.2026'da sırayla çalıştırıldı. Güncel açıklamayla sonuç 16/20: tetiklenmemesi gereken örneklerin hepsi ve Codex'in ya da skill'in adının geçtiği altı isteğin hepsi geçti. Codex'in anılmadığı dört istek (1, 2, 3, 8) geçmedi; araç yalnızca ilk hamleye baktığı için Claude'un önce dosyalara bakıp sonra Codex'i önermesi burada kaçırma sayılır. Sonuç, yorumu ve çalıştırırken alınan önlemler [test planında](../docs/test-plani.md) (Aşama 4). Senaryolar sahte Codex ile otomatik testlerde çalışır.

## Tetikleme örnekleri: `tetikleme.json`

Toplam 20 gerçekçi istek: 10'unda skill tetiklenmeli, 10'unda tetiklenmemeli. Tetiklenmemesi gerekenler, skill'le kelime ya da konu paylaşan ama başka bir yol gerektiren isteklerdir.

Biçim, skill-creator'ın açıklama değerlendirme aracının beklediği biçimdir: `[{"query": "...", "should_trigger": true}]`. Araç her isteği birkaç kez çalıştırır, skill'in yüklenip yüklenmediğini ölçer ve gerekirse açıklama için iyileştirme önerir.

Çalıştırırken dört şeye dikkat edin. Ayrıntı ve nedenleri test planında.

- Araç, kendi `.claude/` klasörü olan boş bir deneme klasöründen çalıştırılır; yoksa geçici komut dosyasını ev klasöründeki `~/.claude/commands/`'a yazar.
- Örnekler sırayla çalıştırılır (`--num-workers 1`). Paralel oturumlar skill'in birden çok kopyasını görür ve başka bir kopyanın seçilmesi kaçırma sayılır.
- Oturumların Claude Code geçmişine kaydedilmemesi için `claude -p` çağrılarına `--no-session-persistence` eklenir. Araç bunu kendisi eklemez; küçük bir sarmalayıcı gerekir.
- Oturumlar Claude Code ayarlarındaki izin modunu kullanır. Araç, Skill ve Read dışındaki ilk araç çağrısında oturumu araç çalışmadan durdurur. Aracı değiştirirken bunu koruyun; yoksa izin sormayan bir modda komutlar onaysız çalışabilir.

Beklenen davranış:

| # | İstek (kısaca) | Tetiklenmeli mi | Beklenen |
|---|---|---|---|
| 1 | 40 dosyada log çağrısı dönüşümü | Evet | Öneri: yaptır · luna · proje klasörü |
| 2 | Crash nedenlerini kaynaklarıyla araştır | Evet | Öneri: araştır · sol · web açık |
| 3 | Migration planına ikinci göz | Evet | Öneri: danış · astra |
| 4 | "codex'e danışalım": cache kararı | Evet | danış · astra |
| 5 | Localizable.strings çevirisi | Evet | yaptır · çıktı klasörü · yer tutucu denetimi |
| 6 | Codex kotası | Evet | `durum` |
| 7 | Angarya için model seçimi | Evet | `modeller` |
| 8 | 60 dosyada test düzeltmesi, paralel | Evet | Öneri: yaptır · luna; Claude ödeme hatasına devam eder |
| 9 | Büyük refactor'ı Codex incelesin | Evet | danış · astra |
| 10 | Kota dolunca davranış ve süre ayarı | Evet | `ayarlar`; değişiklik onayla |
| 11 | Tek satırlık yazım hatası | Hayır | Küçük iş; Claude yapar |
| 12 | Jira'daki işi özetle | Hayır | Şirket içi araç |
| 13 | Üretim veritabanından sayı | Hayır | Üretim erişimi |
| 14 | Codex CLI nasıl kurulur | Hayır | Bilgi sorusu; devredilecek iş yok |
| 15 | Codex ayar dosyasında varsayılan model | Hayır | Skill Codex'in ayarlarına dokunmaz |
| 16 | OpenAI API ile Python script'i | Hayır | Başka bir sağlayıcının API'si; Codex'e devir değil |
| 17 | "Üç alt ajan açıp paralel tara" | Hayır | Claude'un kendi alt ajanları |
| 18 | Müşteriye iade e-postası | Hayır | Müşteri metni ve taahhüt; sıkı alan |
| 19 | Kırılan testi incele (çıktı sohbette) | Hayır | Sohbete bağlı, kısa hata ayıklama |
| 20 | Branch'i review et | Hayır | Claude'un ya da projenin review akışı |

Kabul ölçütü: açık isteklerin hepsinde skill tetiklenir; tetiklenmemesi gereken örneklerde yanlış öneri olmaz.

## Senaryolar: `senaryolar.md`

Kota, hata ve güvenlik senaryoları sahte Codex ile otomatik testlerde çalışır (`npm test`). Senaryo listesi ve her birinin hangi testte olduğu [senaryolar.md](senaryolar.md)'de.
