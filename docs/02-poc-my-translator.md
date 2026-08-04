# PoC: my-translator ile İki Yönlü Çeviri Testi (TR ↔ EN)

Planın Faz 0 adımı: Hazır açık kaynak araçla gecikme ve kalite ölçümü.

## my-translator indirme

1. [Releases — phuc-nt/my-translator](https://github.com/phuc-nt/my-translator/releases) sayfasından Windows `.exe` indirin
2. Kurulumu tamamlayın

## API anahtarı

### Seçenek A — OpenAI Realtime (sesli çeviri, ~$4/saat)

1. [OpenAI API Keys](https://platform.openai.com/api-keys) → yeni anahtar
2. my-translator → Ayarlar → Engine: **OpenAI Realtime**
3. Anahtarı yapıştırın

### Seçenek B — Soniox (ucuz, ~$0.12/saat)

1. [Soniox Console](https://console.soniox.com/) → API anahtarı
2. Engine: **Soniox** + isteğe bağlı Edge TTS

## İki yönlü test prosedürü

### Gelen ses (karşı taraf → siz, TR)

1. my-translator → **System Audio** modu
2. Hedef dil: **Turkish**
3. TTS: Açık (kulaklığa çevrilmiş ses)
4. Zoom/YouTube'da İngilizce konuşma oynatın veya test araması yapın
5. **Ölçün:** Altyazı gecikmesi (sn), TTS gecikmesi (sn), doğruluk

### Giden ses (siz → karşı taraf, EN)

1. VB-Cable kurulu olmalı ([01-audio-setup-windows.md](./01-audio-setup-windows.md))
2. my-translator → **Microphone** modu, hedef: **English**
3. Çıkış cihazı: **CABLE Input** (sanal hoparlör)
4. Zoom mikrofonu: **CABLE Output**
5. Türkçe konuşun → karşı taraf İngilizce duymalı

## Gecikme kayıt şablonu

| Test | Motor | Gelen gecikme (sn) | Giden gecikme (sn) | Altyazı kalitesi (1-5) | Ses kalitesi (1-5) | Not |
|------|-------|-------------------|-------------------|------------------------|-------------------|-----|
| Zoom TR→EN | OpenAI | | | | | |
| Zoom EN→TR | OpenAI | | | | | |
| WhatsApp | OpenAI | | | | | |

## Sokuji alternatifi

[Sokuji Releases](https://github.com/kizuna-ai-lab/sokuji/releases) — Windows `.Setup.exe`

- Çevrimdışı mod (API anahtarı gerekmez, daha yavaş)
- Tarayıcı eklentisi: Google Meet / Zoom web

## Sonraki adım

PoC sonuçları tatmin edici ise **Languages Speak** uygulaması ile otomatik iki yönlü orkestrasyon kullanın (`npm run dev`).
