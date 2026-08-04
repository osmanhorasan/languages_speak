# Languages Speak

**Canlı sesli ve görüntülü aramalarda iki yönlü çeviri** — WhatsApp Desktop, Zoom, Teams, Google Meet.

Tamamen **ücretsiz yerel mod** (varsayılan): Sherpa streaming STT + çeviri + Windows TTS. API anahtarı gerekmez.

---

## Özellikler

| Özellik | Açıklama |
|---------|----------|
| Gelen hat | Karşı tarafın sesini yakalar → size çevrilmiş ses + altyazı |
| Giden hat | Sizin konuşmanızı çevirir → sanal mikrofondan karşı tarafa gider |
| Push-to-talk | Space basılı tut — tam cümle çevirisi |
| VB-Cable modu | WhatsApp PC için ekran paylaşımı gerekmez |
| Otomatik cihaz seçimi | Kulaklık, mikrofon, CABLE cihazları otomatik atanır |
| OpenAI modu | Opsiyonel — daha düşük gecikme (ücretli) |

---

## Gereksinimler

- **Windows 10/11** (64-bit)
- **Node.js 18+** — geliştirici kurulumu için; **son kullanıcı paketinde taşınabilir Node dahil edilir** (`runtime/node`)
- **Chrome veya Edge**
- **Kulaklık** (yankı önlemek için zorunlu)
- **[VB-Audio Virtual Cable](https://vb-audio.com/Cable/)** (ücretsiz)
- Türkçe/İngilizce **Windows konuşma paketleri** (Ayarlar → Saat ve dil → Konuşma)

---

## Kurulum

```powershell
git clone <repo-url> languages_speak
cd languages_speak
npm install
```

VB-Cable kurulumunu tamamlayın ve bilgisayarı yeniden başlatın.

---

## Çalıştırma

### Geliştirme (web + ayrı API)

```powershell
npm run dev
```

- Arayüz: http://localhost:5173  
- API: http://localhost:3001  

Yalnızca API çalıştırmak için:

```powershell
npm run dev:api
```

Yalnızca web arayüzü:

```powershell
npm run dev:web
```

### Production (tek port — önerilen)

```powershell
npm run build
npm start
```

**Arayüz + API birlikte:** http://localhost:3001

### Production (ayrı portlar)

```powershell
npm run preview
```

- Arayüz: http://localhost:5173
- API: http://localhost:3001

---

## Hızlı başlangıç (WhatsApp Desktop)

### 1. Languages Speak

1. Kurulum sihirbazını tamamlayın (ses cihazları otomatik seçilir)
2. **Duyduğunuz dil:** Türkçe · **Giden dil:** English
3. **Gelen ses yakalama:** VB-Cable
4. **Çeviriyi Başlat**

### 2. WhatsApp (arama sırasında ⋮ → Ses)

| Ayar | Seç |
|------|-----|
| Mikrofon | **CABLE Output** |
| Hoparlör | **CABLE Input** |

### 3. Konuşma

- Karşı taraf İngilizce konuşur → siz Türkçe ses + altyazı duyarsınız
- **Space** basılı tut → Türkçe konuş → bırak → karşı taraf İngilizce duyar

```
Karşı taraf → WhatsApp → CABLE Input → CABLE Output → [Çeviri] → Kulaklık
Siz (Space)  → Mikrofon → [Çeviri] → CABLE Input → WhatsApp
```

> WhatsApp hoparlörü fiziksel kulaklıktaysa çeviri **çalışmaz** — ses CABLE Input'a gitmeli.

---

## Teknoloji

| Bileşen | Yerel mod | Konum |
|---------|-----------|-------|
| STT | Sherpa-onnx streaming (EN Zipformer + TR Kroko) | Node sunucusu + WebSocket |
| Çeviri | MarianMT + Google fallback | Node sunucusu |
| TTS | Windows SAPI | Node sunucusu |
| Sanal mikrofon | VB-Audio Virtual Cable | Windows |

İlk oturumda Sherpa STT modelleri indirilir (~220 MB). Sonrasında internet olmadan da çalışabilir.

Beklenen gecikme (3 sn konuşma): STT ~0,2–0,8 sn (kısmi altyazı konuşurken), toplam pipeline ~2–4 sn.

---

## Streaming STT & ses testi

**Streaming:** Konuşurken PCM kareleri WebSocket (`/api/stt/stream`) ile sunucuya akar; kısmi altyazı + final metin döner. Final metinde çeviri + TTS tetiklenir.

**Sherpa kurulum:** Ayarlar → Sherpa STT veya Kurulum sihirbazı → modelleri indir. `.cache/sherpa/{en,tr}/` altına çıkarılır.

**Ses yolu testi:** Ana sayfada **Tüm testleri çalıştır** — API, mikrofon, CABLE, kulaklık TTS, sanal mikrofon.

**Ortam değişkenleri:** `.env` içinde `SHERPA_PROVIDER=cpu|cuda`, `SHERPA_THREADS=4`. `/api/health` → `stt: "sherpa-onnx-streaming"`.

**Benchmark:** `node tools/benchmark-stt.mjs sample.wav tr` — aynı WAV ile STT süresi.

**Otomatik testler:** `npm test` — birim + entegrasyon. `npm run test:integration` — yalnızca API.

**Whisper modeli:** Ana sayfa → Dil & motor → Tiny / Base / Small. `.env`: `WHISPER_MODEL=base`.

**Windows kurulum paketi:**
```powershell
npm run installer:run          # PowerShell kurulum
```
Arayüzden: **Kurulum sihirbazı** adım 1 veya ana sayfa **Sistem kurulumu** — canlı ilerleme yüzdesi.

```powershell
npm run installer:stage        # .exe için staging
ISCC installer\LanguagesSpeak.iss
```
Detay: [`installer/README.md`](./installer/README.md)

---

`.env.example` dosyasını `.env` olarak kopyalayın:

```env
OPENAI_API_KEY=sk-...
```

Motor seçiminden **OpenAI Realtime** seçin.

---

## Proje yapısı

```
languages_speak/
├── apps/web/             # React arayüz (PC öncelikli)
├── services/api/         # Express API (TypeScript)
│   └── src/
│       ├── index.ts      # API bootstrap
│       ├── app.ts        # Route tanımları
│       ├── localAi.ts    # Whisper + çeviri
│       └── localTts.ts   # Windows TTS
├── packages/shared/      # Ortak tipler ve dil sabitleri
├── installer/            # Windows kurulum paketi
└── docs/                 # Ses kurulum rehberleri
```

---

## Sorun giderme

| Sorun | Çözüm |
|-------|-------|
| **API kapalı** badge | `npm run dev` veya `npm run dev:api` çalıştırın |
| Karşı taraf çevrilmeden duyuluyor | WhatsApp hoparlör = CABLE Input |
| Tüm sesler kapandı | Ekran paylaşımı yerine VB-Cable modu kullanın |
| Cümle yarım çevriliyor | Space ile konuşun, bırakınca tam cümle işlenir |
| EncodingError | Sayfayı yenileyin (güncel sürümde düzeltildi) |

Detaylı rehberler: [`docs/`](./docs/)

---

## Lisans

Private — kişisel kullanım.
