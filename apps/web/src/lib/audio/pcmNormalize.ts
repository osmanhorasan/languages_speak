import { computeRms } from "./resample";

/** Sessiz mikrofon/CABLE kayıtlarını STT öncesi hedef seviyeye getir. */
export function normalizePcmForStt(
  samples: Float32Array,
  targetRms = 0.05,
  maxGain = 8
): Float32Array {
  const rms = computeRms(samples);
  if (rms < 0.0008) return samples;

  const gain = Math.min(maxGain, targetRms / rms);
  if (gain <= 1.02) return samples;

  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const v = samples[i] * gain;
    out[i] = v > 1 ? 1 : v < -1 ? -1 : v;
  }
  return out;
}
