/** Whisper'ın sessizlikte ürettiği hayalet metinler — gerçek konuşma değil. */
const NOISE_PATTERNS = [
  /^\[blank[_\s-]*audio\]$/i,
  /^blank audio$/i,
  /^\(silence\)$/i,
  /^\.+$/,
  /^,+$/,
  /^you\.?$/i,
  /^subtitle[s]?\.?$/i,
  /^music\.?$/i,
  /^applause\.?$/i,
  /^thanks for watching\.?$/i,
  /^please subscribe\.?$/i,
];

export function normalizeTranscript(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function isNoiseTranscript(text: string): boolean {
  const t = normalizeTranscript(text);
  if (!t || t.length < 2) return true;
  if (NOISE_PATTERNS.some((p) => p.test(t))) return true;
  if (/^\[blank[_\s-]*audio\]$/i.test(t.replace(/\s+/g, ""))) return true;
  return false;
}

export function isDuplicateTranscript(
  text: string,
  lastText: string,
  opts?: { lastAtMs?: number; windowMs?: number; nowMs?: number }
): boolean {
  const a = normalizeTranscript(text).toLowerCase();
  const b = normalizeTranscript(lastText).toLowerCase();
  if (!a || !b || a !== b) return false;

  if (opts?.windowMs != null && opts.lastAtMs != null) {
    const now = opts.nowMs ?? Date.now();
    return now - opts.lastAtMs < opts.windowMs;
  }

  return true;
}

export function hasMinimumSpeechEnergy(samples: Float32Array, minRms = 0.004): boolean {
  if (samples.length === 0) return false;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length) >= minRms;
}
