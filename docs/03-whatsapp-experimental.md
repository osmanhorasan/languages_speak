# WhatsApp Desktop — Deneysel Destek

WhatsApp Desktop resmi olarak sanal mikrofon/kamera desteklemez. Bu rehber, Languages Speak ile deneme yapmak isteyenler içindir.

## Bilinen kısıtlamalar

- WhatsApp Web **arama desteklemez** — yalnızca WhatsApp Desktop uygulaması
- Sanal cihazlar resmi olarak desteklenmiyor
- Grup araması yok
- Ses ducking (arama başlayınca diğer seslerin kısılması) sık görülür

## Önerilen yapılandırma (VB-Cable)

1. VB-Cable kurulu olmalı
2. WhatsApp Desktop → arama sırasında **⋮** → **Ses ve video**
3. **Mikrofon:** `CABLE Output (VB-Audio Virtual Cable)`
4. **Hoparlör:** `CABLE Input (VB-Audio Virtual Cable)`
5. Languages Speak:
   - Kulaklık → fiziksel kulaklığınız
   - Sanal mikrofon → CABLE Input
   - Gelen ses yakalama → CABLE Output

## Test prosedürü

1. WhatsApp Desktop'ta test kişisine sesli arama
2. Languages Speak oturumunu başlatın (gelen ses modu: **VB-Cable**)
3. Karşı taraf İngilizce konuşsun → altyazı + Türkçe TTS
4. Space (PTT) ile Türkçe konuşun → karşı taraf İngilizce duymalı

## Sorun giderme

| Sorun | Çözüm |
|-------|-------|
| WhatsApp mikrofon listesinde CABLE yok | Uygulamayı yeniden başlatın; Windows ses ayarlarında CABLE etkin mi kontrol edin |
| Karşı taraf ham İngilizce duyuyor | Gelen hat çalışmıyor — WhatsApp hoparlörü CABLE Input olmalı |
| Gecikme çok yüksek | Push-to-talk kullanın; WhatsApp yerine Zoom deneyin |

## Zoom / Teams karşılaştırması

| Platform | Sanal mikrofon | Önerilen |
|----------|----------------|----------|
| Zoom | ✓ Güvenilir | Birincil |
| Teams | ✓ Güvenilir | Birincil |
| Google Meet | ✓ İyi | Birincil |
| WhatsApp Desktop | △ Deneysel | İkincil |

Detaylı ses kurulumu: [01-audio-setup-windows.md](./01-audio-setup-windows.md)
