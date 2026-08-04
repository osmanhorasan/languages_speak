# Windows Ses Kurulumu — VB-Cable

Bu rehber, Zoom / Teams / Meet / WhatsApp Desktop aramalarında iki yönlü canlı çeviri için gerekli sanal ses altyapısını kurar.

## Gereksinimler

- Windows 10 64-bit (1903+) veya Windows 11
- Kulaklık (yankı önlemek için **zorunlu**)
- Yönetici hakları (sürücü kurulumu)

## 1. VB-Audio Virtual Cable

1. [VB-Audio Cable](https://vb-audio.com/Cable/) indirin
2. ZIP'i açın, `VBCABLE_Setup_x64.exe` dosyasını **Yönetici olarak çalıştır**
3. Kurulum sonrası bilgisayarı yeniden başlatın
4. **Ayarlar → Sistem → Ses** içinde şu cihazları görmelisiniz:
   - **CABLE Input** (sanal hoparlör — Languages Speak çevrilmiş sesi buraya gönderir)
   - **CABLE Output** (sanal mikrofon — WhatsApp/Zoom bunu mikrofon olarak seçer)

## 2. Cihaz yönlendirmesi

| Bileşen | Windows / uygulama ayarı |
|---------|--------------------------|
| Kulaklık | Languages Speak → çevrilmiş gelen ses |
| Mikrofonunuz | Languages Speak → sizin konuşmanız |
| CABLE Input | Languages Speak → giden çevrilmiş ses |
| CABLE Output | WhatsApp/Zoom → mikrofon |
| CABLE Input | WhatsApp → hoparlör (karşı tarafın sesi Languages Speak'e gider) |

### Zoom / Teams mikrofon ayarı

Arama uygulamasında:

- **Mikrofon:** `CABLE Output (VB-Audio Virtual Cable)`
- **Hoparlör (WhatsApp):** `CABLE Input` — fiziksel kulaklık seçiliyse gelen çeviri çalışmaz

## 3. Windows İletişim sesi (ducking) kapatma

Arama başlayınca diğer uygulamaların sesi kısılıyorsa:

1. `mmsys.cpl` çalıştırın (Win+R)
2. **İletişim** sekmesi → **Hiçbir şey yapma** → Uygula
3. Gerekirse önce **Tüm diğer sesleri sessize al**, sonra tekrar **Hiçbir şey yapma** seçin

## 4. Zoom test senaryosu

### Hazırlık

1. Languages Speak uygulamasını açın
2. **Kaynak dil:** İngilizce, **Hedef dil (duyduğunuz):** Türkçe
3. **Giden hedef dil:** İngilizce
4. OpenAI API anahtarınızı ayarlardan girin (OpenAI modu) veya yerel modu seçin

### Test adımları

1. Zoom test toplantısı oluşturun veya bir arkadaşınızı davet edin
2. Zoom → **Ayarlar → Ses:**
   - Mikrofon: `CABLE Output`
   - Hoparlör: Kulaklığınız
3. Languages Speak'te **Çeviriyi Başlat**
4. Karşı taraf İngilizce konuşsun → Türkçe ses + altyazı duymalısınız
5. Siz Türkçe konuşun (veya Space ile push-to-talk) → Karşı taraf İngilizce duymalı

### Sorun giderme

| Sorun | Çözüm |
|-------|-------|
| Karşı taraf sizi duymuyor | Zoom mikrofon = CABLE Output; giden pipeline çalışıyor mu kontrol edin |
| Çift ses / yankı | Kulaklık kullanın; hoparlör kapalı |
| Gelen çeviri yok | WhatsApp hoparlör = CABLE Input; oturum panelinde gelen ses çubuğu hareket etmeli |
| WhatsApp sanal mikrofon görmüyor | WhatsApp → arama sırasında ⋮ → Ses ayarları → mikrofonu manuel seçin |

## 5. Hızlı doğrulama komutu

PowerShell'de ses cihazlarını listeleyin:

```powershell
Get-CimInstance Win32_SoundDevice | Select-Object Name, Status
```

`VB-Audio Virtual Cable` listede görünmelidir.
