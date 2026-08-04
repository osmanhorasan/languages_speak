import cors from "cors";
import express, { type Express, type Response } from "express";
import path from "path";
import { OPENAI_OUTPUT_LANGUAGES } from "@languages-speak/shared";
import {
  initLocalAi,
  preloadPair,
  translateLocal,
  translateLocalFast,
  getGpuInfo,
} from "./localAi.js";
import { listInstalledVoices } from "./localTts.js";
import { listTtsVoices } from "./sherpaTtsModels.js";
import { installTtsVoice, isTtsVoiceInstalling } from "./ttsInstaller.js";
import { synthesizeTtsCascade } from "./ttsCascade.js";
import type { TtsVoiceId } from "@languages-speak/shared";
import { processSpeakFromText } from "./utterancePipeline.js";
import { registerInstallRoutes } from "./installRoutes.js";
import { WEB_DIST_DIR } from "./paths.js";
import { getSherpaStatus, listSherpaModels } from "./sherpaModels.js";
import { isSherpaInstallRunning, runSherpaInstall } from "./sherpaInstallService.js";
import type { TtsVoiceGender } from "@languages-speak/shared";
import { getEngineStatus } from "./engineStatus.js";
import { transcribeWhisper, isWhisperAvailable } from "./whisperStt.js";

const LANGUAGE_LABELS: Record<string, string> = {
  tr: "Turkish",
  en: "English",
  de: "German",
  es: "Spanish",
  fr: "French",
  it: "Italian",
  ru: "Russian",
  ja: "Japanese",
  zh: "Chinese",
  ko: "Korean",
  ar: "Arabic",
  pt: "Portuguese",
};

export interface CreateAppOptions {
  production?: boolean;
  clientOrigins?: string[];
  serveClient?: boolean;
}

function requireApiKey(res: Response): string | null {
  const key = process.env.OPENAI_API_KEY;
  if (!key || key === "sk-your-key-here") {
    res.status(500).json({
      error: "OPENAI_API_KEY .env dosyasında tanımlı değil.",
    });
    return null;
  }
  return key;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const { production = false, clientOrigins, serveClient = true } = options;
  const PORT = process.env.PORT || 3001;
  const origins = clientOrigins ?? [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
  ];

  const app = express();
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: "2mb" }));

  registerInstallRoutes(app);

  app.get("/api/health", async (_req, res) => {
    let ttsVoices: Awaited<ReturnType<typeof listInstalledVoices>> = [];
    try {
      ttsVoices = await listInstalledVoices();
    } catch {
      /* ignore */
    }
    const sherpa = getSherpaStatus();
    res.json({
      ok: true,
      mode: "local",
      translate: "google+nllb+marian",
      tts: "edge+sherpa+sapi",
      stt: "sherpa+whisper",
      streaming: true,
      hasApiKey: Boolean(process.env.OPENAI_API_KEY?.startsWith("sk-")),
      gpu: getGpuInfo(),
      sherpa,
      ttsVoices,
      engines: await getEngineStatus().catch(() => null),
    });
  });

  app.get("/api/stt/status", (_req, res) => {
    res.json(getSherpaStatus());
  });

  app.get("/api/stt/models", (_req, res) => {
    res.json({ models: listSherpaModels(), status: getSherpaStatus() });
  });

  app.post("/api/stt/install", async (_req, res) => {
    if (isSherpaInstallRunning()) {
      res.status(409).json({ error: "Sherpa kurulumu zaten devam ediyor" });
      return;
    }
    try {
      const code = await runSherpaInstall((line, level) => {
        console.log(`[sherpa-install/${level}] ${line}`);
      });
      if (code !== 0) {
        res.status(500).json({ error: "Sherpa model kurulumu başarısız", code });
        return;
      }
      res.json({ ok: true, status: getSherpaStatus() });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  /** Whisper turbo final STT — PCM float32 base64 (16 kHz mono). */
  app.post("/api/stt/finalize", async (req, res) => {
    const { language = "en", sampleRate = 16000, pcmBase64 } = req.body ?? {};
    if (!pcmBase64 || typeof pcmBase64 !== "string") {
      res.status(400).json({ error: "pcmBase64 gerekli" });
      return;
    }
    if (!isWhisperAvailable()) {
      res.status(503).json({ error: "Whisper kullanılamıyor", available: false });
      return;
    }
    try {
      const raw = Buffer.from(pcmBase64, "base64");
      const ab = new ArrayBuffer(raw.byteLength);
      new Uint8Array(ab).set(raw);
      const samples = new Float32Array(ab);
      const t0 = Date.now();
      const text = await transcribeWhisper(samples, String(language), Number(sampleRate) || 16000);
      res.json({
        text: text ?? "",
        ms: Date.now() - t0,
        provider: text ? "whisper" : "none",
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/api/preload", async (req, res) => {
    const { source = "en", target = "tr" } = req.body ?? {};
    try {
      await preloadPair(source, target);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/api/speak", async (req, res) => {
    const {
      text,
      sourceLang = "en",
      targetLang = "tr",
      ttsLang,
      gender = "female",
      ttsRate = 0,
      sttMs = 0,
    } = req.body ?? {};

    if (!text?.trim()) {
      res.status(400).json({ error: "Metin gerekli" });
      return;
    }

    try {
      const result = await processSpeakFromText({
        text: String(text),
        sourceLang: String(sourceLang),
        targetLang: String(targetLang),
        ttsLang: String(ttsLang ?? targetLang),
        gender: (gender === "male" ? "male" : "female") as TtsVoiceGender,
        ttsRate: Number(ttsRate) || 0,
        sttMs: Number(sttMs) || 0,
      });
      res.setHeader("X-Timing-Total-Ms", String(result.timing.totalMs));
      res.setHeader("X-Timing-Stt-Ms", String(result.timing.sttMs));
      res.setHeader("X-Timing-Translate-Ms", String(result.timing.translateMs));
      res.setHeader("X-Timing-Tts-Ms", String(result.timing.ttsMs));
      res.json({
        text: result.text,
        translated: result.translated,
        audioBase64: result.audio.toString("base64"),
        timing: result.timing,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/api/translate-local", async (req, res) => {
    const { text, source = "en", target = "tr", mode = "quality" } = req.body ?? {};
    if (!text?.trim()) {
      res.json({ translated: "" });
      return;
    }
    try {
      const translated =
        mode === "fast"
          ? await translateLocalFast(text, source, target)
          : await translateLocal(text, source, target);
      res.json({ translated });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/api/translate", async (req, res) => {
    const { text, targetLanguage = "tr", engine = "openai" } = req.body ?? {};
    if (!text?.trim()) {
      res.json({ translated: "" });
      return;
    }

    if (engine !== "openai") {
      res.status(400).json({ error: "Ücretsiz mod /api/translate-local kullanır." });
      return;
    }

    const apiKey = requireApiKey(res);
    if (!apiKey) return;

    const targetLabel = LANGUAGE_LABELS[targetLanguage] ?? targetLanguage;
    try {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content: `Translate to ${targetLabel}. Return only the translation.`,
            },
            { role: "user", content: text },
          ],
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        res.status(response.status).json(data);
        return;
      }
      res.json({
        translated: data.choices?.[0]?.message?.content?.trim() ?? "",
        engine: "openai",
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/api/tts", async (req, res) => {
    const { text, language = "tr", gender = "female", rate = 0 } = req.body ?? {};
    if (!text?.trim()) {
      res.status(400).json({ error: "Metin gerekli" });
      return;
    }

    try {
      // Edge (online) → Sherpa (offline) → SAPI → Google TTS
      const result = await synthesizeTtsCascade(text, language, gender, rate);
      res.setHeader("Content-Type", result.contentType);
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Tts-Provider", result.provider);
      res.send(result.audio);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const status = message.includes("TTS sesi bulunamadi") ? 422 : 500;
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/tts/voices", async (_req, res) => {
    try {
      const voices = await listInstalledVoices(true);
      res.json({ voices });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // Yerel sherpa TTS sesleri — kurulu durumu (panel için).
  app.get("/api/tts/models", (_req, res) => {
    try {
      const voices = listTtsVoices().map((v) => ({
        ...v,
        installing: isTtsVoiceInstalling(v.id),
      }));
      res.json({ voices });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // Bir sesi indir/kur (Piper int8 arşivi veya MMS dosyaları).
  app.post("/api/tts/models/install", async (req, res) => {
    const voiceId = String(req.body?.voiceId ?? "") as TtsVoiceId;
    if (!voiceId) {
      res.status(400).json({ error: "voiceId gerekli" });
      return;
    }
    try {
      await installTtsVoice(voiceId);
      res.json({ ok: true, voices: listTtsVoices() });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.post("/api/session", async (req, res) => {
    const apiKey = requireApiKey(res);
    if (!apiKey) return;

    const { targetLanguage = "en", pipeline = "outgoing" } = req.body ?? {};
    const lang = String(targetLanguage).toLowerCase();
    const effectiveOutput = OPENAI_OUTPUT_LANGUAGES.has(lang) ? lang : "en";
    const noiseReduction = pipeline === "incoming" ? "far_field" : "near_field";

    try {
      const response = await fetch(
        "https://api.openai.com/v1/realtime/translations/client_secrets",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            session: {
              model: "gpt-realtime-translate",
              audio: {
                input: {
                  transcription: { model: "gpt-realtime-whisper" },
                  noise_reduction: { type: noiseReduction },
                },
                output: { language: effectiveOutput },
              },
            },
          }),
        }
      );

      const data = await response.json();
      if (!response.ok) {
        res.status(response.status).json(data);
        return;
      }

      res.json({
        ...data,
        requestedLanguage: lang,
        effectiveOutputLanguage: effectiveOutput,
        usesTranscriptFallback: !OPENAI_OUTPUT_LANGUAGES.has(lang),
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  if (production && serveClient) {
    app.use(express.static(WEB_DIST_DIR));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.sendFile(path.join(WEB_DIST_DIR, "index.html"));
    });
  }

  return app;
}
