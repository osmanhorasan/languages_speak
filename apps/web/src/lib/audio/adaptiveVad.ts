import { measureInputLevel } from "./vadCapture";

const MIN_THRESHOLD = 0.004;
const MAX_THRESHOLD = 0.035;
const DEFAULT_THRESHOLD = 0.008;

/** CABLE loopback — genelde daha sessiz; gelen hat için daha düşük eşik. */
const INCOMING_MIN_THRESHOLD = 0.0025;
const INCOMING_MAX_THRESHOLD = 0.014;
const INCOMING_DEFAULT_THRESHOLD = 0.006;

const OUTGOING_MIN_THRESHOLD = 0.0025;
const OUTGOING_MAX_THRESHOLD = 0.011;
const OUTGOING_DEFAULT_THRESHOLD = 0.005;

/** Ortam gürültüsüne göre VAD eşiği kalibre et. */
export async function calibrateSpeechThreshold(
  stream: MediaStream,
  durationMs = 1800,
  multiplier = 3.2
): Promise<number> {
  try {
    const { avgRms, peakRms } = await measureInputLevel(stream, durationMs, () => {});
    const base = Math.max(avgRms * multiplier, peakRms * 0.45, MIN_THRESHOLD);
    return Math.min(base, MAX_THRESHOLD);
  } catch {
    return DEFAULT_THRESHOLD;
  }
}

/** Giden mikrofon eşiği — test edilebilir saf hesap. */
export function computeOutgoingSpeechThreshold(
  avgRms: number,
  peakRms: number,
  multiplier = 2.4
): number {
  const base = Math.max(avgRms * multiplier, peakRms * 0.3, OUTGOING_MIN_THRESHOLD);
  return Math.min(base, OUTGOING_MAX_THRESHOLD);
}

/** Giden mikrofon (sürekli dinleme) için hassas VAD eşiği. */
export async function calibrateOutgoingSpeechThreshold(
  stream: MediaStream,
  durationMs = 1200,
  multiplier = 2.4
): Promise<number> {
  try {
    const { avgRms, peakRms } = await measureInputLevel(stream, durationMs, () => {});
    return computeOutgoingSpeechThreshold(avgRms, peakRms, multiplier);
  } catch {
    return OUTGOING_DEFAULT_THRESHOLD;
  }
}

/** Gelen hat eşiği — test edilebilir saf hesap. */
export function computeIncomingSpeechThreshold(
  avgRms: number,
  peakRms: number,
  multiplier = 2.2
): number {
  const base = Math.max(avgRms * multiplier, peakRms * 0.28, INCOMING_MIN_THRESHOLD);
  return Math.min(base, INCOMING_MAX_THRESHOLD);
}

/** Gelen CABLE/sistem sesi için daha hassas VAD eşiği. */
export async function calibrateIncomingSpeechThreshold(
  stream: MediaStream,
  durationMs = 1800,
  multiplier = 2.2
): Promise<number> {
  try {
    const { avgRms, peakRms } = await measureInputLevel(stream, durationMs, () => {});
    return computeIncomingSpeechThreshold(avgRms, peakRms, multiplier);
  } catch {
    return INCOMING_DEFAULT_THRESHOLD;
  }
}

export function describeThreshold(threshold: number): string {
  if (threshold <= 0.006) return "hassas";
  if (threshold >= 0.018) return "geniş";
  return "normal";
}
