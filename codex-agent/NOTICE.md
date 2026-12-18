# Atıflar ve lisanslar

codex-agent MIT lisansıyla dağıtılır; lisans metni bu klasördeki [LICENSE](LICENSE) dosyasında. Aşağıdaki açık kaynak projelerden yararlanır.

## amelnagdy/delegate-skills — codex-delegate

- Kaynak: https://github.com/amelnagdy/delegate-skills, commit `b61f641b8a84a8be7659de9818cabefbb0e2eefb`
- Lisans: MIT
- Kullanım: `scripts/relay.mjs`, `codex-delegate/scripts/relay.mjs`'ten uyarlanmıştır.
  - Alınanlar: `codex exec` argümanlarının kuruluşu ve oturuma devam ederken seçeneklerin sırası, süreç grubunu durdurma, gözcü zamanlayıcı (SIGTERM, 10 saniye sonra SIGKILL), relay'e gelen sinyalde Codex'i durdurma, Codex çıktıktan sonra boruları boşaltma, olay satırlarını çözme ve oturum kimliğini çıkarma, hata çıktısının sonunu okuma, sonucu atomik yazma, ortamı temizleme.
  - Değişenler: alt komutlar (`hazirla`, `tara`, `calistir`, `karar`, `durdur`, `vazgec`), görev metni taraması ve onay özeti, kota kapısı, proje kilidi, geri alma kaydı, dosya listesi ve fark, rapor şeması, olay kaydında gizli dosya ve sandbox engeli taraması, dikkat edilecek komutların listelenmesi, tam erişim onay kapısı, geçmiş kaydı, Codex'in giriş kabuğunu kapatma (`allow_login_shell=false`). Filo (lane) ve Windows desteği çıkarıldı.

```
MIT License

Copyright (c) 2026 Ahmed Mohammed (amElnagdy)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## openai/codex-plugin-cc

- Kaynak: https://github.com/openai/codex-plugin-cc, commit `db52e28`
- Lisans: Apache-2.0
- Kullanım: yalnızca fikir. Görev metnini bloklara ayırma ve inceleme kurgusu tasarımı etkiledi; metin ya da kod kopyalanmadı.

## trailofbits/skills — second-opinion

- Kaynak: https://github.com/trailofbits/skills, commit `c8b8821`
- Lisans: CC-BY-SA-4.0
- Kullanım: yalnızca fikir. İkinci görüş (danış) akışının kurgusunu etkiledi; metin kopyalanmadı.
