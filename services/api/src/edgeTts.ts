import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { TtsVoiceGender } from "@languages-speak/shared";
import { normalizeTtsGender, normalizeTtsRate } from "./localTts.js";

/** Dil + cinsiyet → Edge neural ShortName */
const EDGE_VOICES: Record<string, Record<TtsVoiceGender, string>> = {
  tr: { female: "tr-TR-EmelNeural", male: "tr-TR-AhmetNeural" },
  en: { female: "en-US-JennyNeural", male: "en-US-GuyNeural" },
  de: { female: "de-DE-KatjaNeural", male: "de-DE-ConradNeural" },
  es: { female: "es-ES-ElviraNeural", male: "es-ES-AlvaroNeural" },
  fr: { female: "fr-FR-DeniseNeural", male: "fr-FR-HenriNeural" },
};

function edgeVoiceFor(language: string, gender: string): string {
  const g = normalizeTtsGender(gender);
  const pair = EDGE_VOICES[language] ?? EDGE_VOICES.en;
  return pair[g];
}

/** SAPI rate (-10..10) → Edge prosody rate yüzde string. */
function rateToEdgePercent(rate: number): string {
  const r = normalizeTtsRate(rate);
  if (r === 0) return "+0%";
  const pct = Math.round(r * 10);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

function streamToBuffer(stream: NodeJS.ReadableStream): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    stream.on("data", (c: Buffer) => chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

/** Microsoft Edge neural TTS (anahtarsız, internet gerekir). MP3 döner. */
export async function synthesizeEdgeTts(
  text: string,
  language = "tr",
  gender: string = "female",
  rate = 0
): Promise<Buffer> {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return Buffer.alloc(0);

  const voice = edgeVoiceFor(language, gender);
  const tts = new MsEdgeTTS();
  try {
    await Promise.race([
      tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Edge TTS metadata zaman aşımı")), 8000)
      ),
    ]);
    const { audioStream } = tts.toStream(trimmed, {
      rate: rateToEdgePercent(rate),
    });
    const audio = await Promise.race([
      streamToBuffer(audioStream),
      new Promise<Buffer>((_, reject) =>
        setTimeout(() => reject(new Error("Edge TTS zaman aşımı")), 12000)
      ),
    ]);
    if (!audio || audio.length < 64) {
      throw new Error("Edge TTS boş ses döndü");
    }
    return audio;
  } finally {
    try {
      tts.close();
    } catch {
      /* ignore */
    }
  }
}

export function edgeTtsVoiceLabel(language: string, gender: string): string {
  return edgeVoiceFor(language, gender);
}
