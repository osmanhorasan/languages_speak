import type { TtsVoiceGender } from "@languages-speak/shared";
import { translateLocal } from "./localAi.js";
import { synthesizeTtsCascade } from "./ttsCascade.js";

export interface ProcessSpeakOptions {
  text: string;
  sourceLang: string;
  targetLang: string;
  ttsLang: string;
  gender?: TtsVoiceGender;
  ttsRate?: number;
  sttMs?: number;
}

export interface ProcessSpeakResult {
  text: string;
  translated: string;
  audio: Buffer;
  timing: {
    sttMs: number;
    translateMs: number;
    ttsMs: number;
    totalMs: number;
  };
}

export async function processSpeakFromText(
  options: ProcessSpeakOptions
): Promise<ProcessSpeakResult> {
  const t0 = Date.now();
  const gender = options.gender ?? "female";
  const ttsRate = options.ttsRate ?? 0;
  const sttMs = options.sttMs ?? 0;
  const text = options.text.trim();

  const t1 = Date.now();
  const translated = await translateLocal(text, options.sourceLang, options.targetLang);
  const translateMs = Date.now() - t1;

  const t2 = Date.now();
  const { audio } = await synthesizeTtsCascade(translated, options.ttsLang, gender, ttsRate);
  const ttsMs = Date.now() - t2;

  return {
    text,
    translated,
    audio,
    timing: {
      sttMs,
      translateMs,
      ttsMs,
      totalMs: Date.now() - t0,
    },
  };
}
