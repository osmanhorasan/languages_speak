# Languages Speak API

TypeScript Express servisi — Whisper STT, MarianMT çeviri, Windows TTS.

## Komutlar

```powershell
# Monorepo kökünden
npm run dev:api

# Bu workspace içinden
npm run dev
```

API: `http://localhost:3001`

## Yapı

- `src/app.ts` — HTTP route'ları
- `src/localAi.ts` — Whisper + çeviri
- `src/localTts.ts` — Windows SAPI TTS
- `src/paths.ts` — monorepo kök yolları (`.cache`, `apps/web/dist`)

Mobil istemci bu API'ye `VITE_API_URL` ile bağlanır.
