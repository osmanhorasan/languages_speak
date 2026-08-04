import { createRequire } from "module";
import { ensureSherpaDllPath } from "./sherpaPathFix.js";
import type { TtsVoiceGender } from "@languages-speak/shared";
import { resolveTtsVoiceFor, type TtsModelPaths } from "./sherpaTtsModels.js";

ensureSherpaDllPath();

const require = createRequire(import.meta.url);
const { OfflineTts } = require("sherpa-onnx-node") as {
  OfflineTts: new (config: Record<string, unknown>) => SherpaOfflineTts;
};

interface GeneratedAudio {
  samples: Float32Array;
  sampleRate: number;
}

interface SherpaOfflineTts {
  sampleRate: number;
  numSpeakers: number;
  generate(obj: { text: string; sid: number; speed: number }): GeneratedAudio;
}

const ttsPool = new Map<string, SherpaOfflineTts>();

function sherpaProvider(): string {
  const mode = (process.env.SHERPA_PROVIDER ?? "cpu").toLowerCase();
  return mode === "cuda" ? "cuda" : "cpu";
}

function buildTtsConfig(paths: TtsModelPaths): Record<string, unknown> {
  const vits: Record<string, unknown> = {
    model: paths.model,
    tokens: paths.tokens,
    noiseScale: 0.667,
    noiseScaleW: 0.8,
    lengthScale: 1.0,
  };
  if (paths.dataDir) {
    vits.dataDir = paths.dataDir;
  }
  return {
    model: {
      vits,
      numThreads: Number(process.env.SHERPA_THREADS) || 2,
      provider: sherpaProvider(),
      debug: false,
    },
    maxNumSentences: 1,
  };
}

function getTts(paths: TtsModelPaths): SherpaOfflineTts {
  let tts = ttsPool.get(paths.voiceId);
  if (!tts) {
    tts = new OfflineTts(buildTtsConfig(paths));
    ttsPool.set(paths.voiceId, tts);
  }
  return tts;
}

/** SAPI ölçeği (-10..10) → VITS hız çarpanı (~1.0). */
function rateToSpeed(rate: number): number {
  const r = Number.isFinite(rate) ? rate : 0;
  return Math.max(0.5, Math.min(2.0, 1 + r * 0.05));
}

function encodeWav(samples: Float32Array, sampleRate: number): Buffer {
  const numSamples = samples.length;
  const bytesPerSample = 2;
  const dataSize = numSamples * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * bytesPerSample, 28);
  buffer.writeUInt16LE(bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    let s = samples[i];
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    buffer.writeInt16LE(Math.round(s * 32767), offset);
    offset += 2;
  }
  return buffer;
}

export function isSherpaTtsAvailable(lang: string, gender: TtsVoiceGender): boolean {
  return resolveTtsVoiceFor(lang, gender) !== null;
}

/** Yerel sherpa-onnx ile WAV üret. Model yoksa null döner (çağıran yedeğe düşer). */
export async function synthesizeSherpaTts(
  text: string,
  lang: string,
  gender: TtsVoiceGender,
  rate = 0
): Promise<Buffer | null> {
  const paths = resolveTtsVoiceFor(lang, gender);
  if (!paths) return null;

  const tts = getTts(paths);
  const audio = await Promise.resolve().then(() =>
    tts.generate({ text, sid: 0, speed: rateToSpeed(rate) })
  );
  if (!audio || audio.samples.length === 0) return null;
  return encodeWav(audio.samples, audio.sampleRate);
}
