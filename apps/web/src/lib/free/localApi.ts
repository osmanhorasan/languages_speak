import { apiUrl } from "../apiClient";
import type { TtsVoiceGender } from "../constants";
import {
  blobToAudioBuffer,
  fetchTtsBlob,
  playAudioToDevice,
  resampleTo16kMono,
  startIntervalRecorder,
  startPttRecorder,
  type AudioPlaybackTarget,
  type IntervalRecorderHandle,
  type PttRecorderHandle,
} from "./freeApi";

export {
  blobToAudioBuffer,
  resampleTo16kMono,
  startIntervalRecorder,
  startPttRecorder,
  fetchTtsBlob,
  playAudioToDevice,
  type AudioPlaybackTarget,
  type IntervalRecorderHandle,
  type PttRecorderHandle,
};

export async function preloadModels(source: string, target: string): Promise<void> {
  const res = await fetch(apiUrl("/api/preload"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ source, target }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 404) {
      throw new Error(
        "API sunucusu eski veya kapalı. Terminalde Ctrl+C → npm run dev çalıştırın."
      );
    }
    throw new Error(data.error ?? "Model ön yükleme hatası");
  }
}

export interface SpeakPipelineResult {
  text: string;
  translated: string;
  audioBlob: Blob;
  timing: {
    sttMs: number;
    translateMs: number;
    ttsMs: number;
    totalMs: number;
  };
}

export async function speakFromText(options: {
  text: string;
  sourceLang: string;
  targetLang: string;
  ttsLang: string;
  voiceGender?: TtsVoiceGender;
  ttsRate?: number;
  sttMs?: number;
}): Promise<SpeakPipelineResult> {
  const res = await fetch(apiUrl("/api/speak"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: options.text,
      sourceLang: options.sourceLang,
      targetLang: options.targetLang,
      ttsLang: options.ttsLang,
      gender: options.voiceGender ?? "female",
      ttsRate: options.ttsRate ?? 0,
      sttMs: options.sttMs ?? 0,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Speak pipeline hatası");

  const binary = atob(data.audioBase64 as string);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  return {
    text: data.text ?? "",
    translated: data.translated ?? "",
    audioBlob: new Blob([bytes], { type: "audio/wav" }),
    timing: data.timing ?? { sttMs: 0, translateMs: 0, ttsMs: 0, totalMs: 0 },
  };
}

export type TranslateMode = "fast" | "quality";

export async function localTranslate(
  text: string,
  source: string,
  target: string,
  mode: TranslateMode = "quality"
): Promise<string> {
  const res = await fetch(apiUrl("/api/translate-local"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, source, target, mode }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Çeviri hatası");
  return data.translated ?? "";
}

/** Whisper turbo final STT — float32 PCM @ 16 kHz. Başarısızsa null. */
export async function finalizeSttWhisper(
  samples: Float32Array,
  language: string
): Promise<{ text: string; ms: number } | null> {
  const pcmBase64 = BufferFromFloat32(samples);
  const res = await fetch(apiUrl("/api/stt/finalize"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ language, sampleRate: 16000, pcmBase64 }),
  });
  if (res.status === 503) return null;
  const data = (await res.json().catch(() => ({}))) as {
    text?: string;
    ms?: number;
    error?: string;
  };
  if (!res.ok) return null;
  const text = (data.text ?? "").trim();
  if (!text) return null;
  return { text, ms: data.ms ?? 0 };
}

function BufferFromFloat32(samples: Float32Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    for (let j = 0; j < slice.length; j++) {
      binary += String.fromCharCode(slice[j]);
    }
  }
  return btoa(binary);
}

export async function translateAndSpeak(
  sourceText: string,
  sourceLang: string,
  targetLang: string,
  outputDeviceId?: string,
  voiceGender: import("../constants").TtsVoiceGender = "female"
): Promise<string> {
  const translated = await localTranslate(sourceText, sourceLang, targetLang);
  if (!translated) return "";

  const blob = await fetchTtsBlob(translated, targetLang, voiceGender);
  await playAudioToDevice(blob, outputDeviceId, outputDeviceId ? "exact" : "headphone");
  return translated;
}
