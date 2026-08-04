import type { TtsVoiceGender } from "@languages-speak/shared";
import { synthesizeEdgeTts } from "./edgeTts.js";
import { synthesizeSherpaTts } from "./sherpaTts.js";
import { synthesizeLocalSpeech, hasNativeVoiceForLanguage } from "./localTts.js";
import { synthesizeGoogleTts } from "./googleTts.js";

export interface TtsCascadeResult {
  audio: Buffer;
  contentType: "audio/mpeg" | "audio/wav";
  provider: "edge" | "sherpa" | "sapi" | "google";
}

/**
 * Ücretsiz TTS cascade:
 * 1) Edge neural (online, anahtarsız)
 * 2) Sherpa Piper/MMS (offline)
 * 3) Windows SAPI (dil eşleşirse)
 * 4) Google TTS
 * 5) SAPI son çare
 */
export async function synthesizeTtsCascade(
  text: string,
  language: string,
  gender: TtsVoiceGender | string = "female",
  rate = 0
): Promise<TtsCascadeResult> {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Metin gerekli");

  try {
    const audio = await synthesizeEdgeTts(trimmed, language, gender, rate);
    if (audio.length > 0) {
      return { audio, contentType: "audio/mpeg", provider: "edge" };
    }
  } catch (err) {
    console.warn(`Edge TTS başarısız (${language}/${gender}):`, String(err));
  }

  try {
    const sherpaAudio = await synthesizeSherpaTts(trimmed, language, gender as TtsVoiceGender, rate);
    if (sherpaAudio && sherpaAudio.length > 0) {
      return { audio: sherpaAudio, contentType: "audio/wav", provider: "sherpa" };
    }
  } catch (err) {
    console.warn(`Sherpa TTS başarısız (${language}/${gender}):`, String(err));
  }

  const nativeVoice = await hasNativeVoiceForLanguage(language).catch(() => false);
  if (nativeVoice) {
    const audio = await synthesizeLocalSpeech(trimmed, language, gender, rate);
    return { audio, contentType: "audio/wav", provider: "sapi" };
  }

  try {
    const audio = await synthesizeGoogleTts(trimmed, language);
    if (audio.length > 0) {
      return { audio, contentType: "audio/mpeg", provider: "google" };
    }
  } catch (err) {
    console.warn(`Google TTS başarısız (${language}):`, String(err));
  }

  const audio = await synthesizeLocalSpeech(trimmed, language, gender, rate);
  return { audio, contentType: "audio/wav", provider: "sapi" };
}
