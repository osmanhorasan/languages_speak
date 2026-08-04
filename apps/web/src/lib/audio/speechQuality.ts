import type { SpeechQualityPreset } from "@languages-speak/shared";

export type { SpeechQualityPreset };

export interface SpeechQualityConfig {
  incomingSilenceMs: number;
  outgoingSilenceMs: number;
  incomingMinSpeechMs: number;
  outgoingMinSpeechMs: number;
  minSpeechRms: number;
  vadMultiplier: number;
  vadCalibrationMs: number;
  duplicateWindowMs: number;
  ttsRate: number;
  normalizeTargetRms: number;
  normalizeMaxGain: number;
}

export const SPEECH_QUALITY_OPTIONS: {
  value: SpeechQualityPreset;
  label: string;
  hint: string;
}[] = [
  { value: "fast", label: "Hızlı", hint: "En düşük gecikme · kısa duraklama" },
  { value: "balanced", label: "Dengeli", hint: "Günlük kullanım · önerilen" },
  { value: "accurate", label: "Doğru", hint: "Daha iyi tanıma · biraz daha yavaş" },
];

export function getSpeechQualityConfig(preset: SpeechQualityPreset): SpeechQualityConfig {
  switch (preset) {
    case "fast":
      return {
        incomingSilenceMs: 480,
        outgoingSilenceMs: 420,
        incomingMinSpeechMs: 120,
        outgoingMinSpeechMs: 160,
        minSpeechRms: 0.0035,
        vadMultiplier: 2.6,
        vadCalibrationMs: 1200,
        duplicateWindowMs: 3500,
        ttsRate: 3,
        normalizeTargetRms: 0.045,
        normalizeMaxGain: 6,
      };
    case "accurate":
      return {
        incomingSilenceMs: 650,
        outgoingSilenceMs: 700,
        incomingMinSpeechMs: 320,
        outgoingMinSpeechMs: 350,
        minSpeechRms: 0.0025,
        vadMultiplier: 3.5,
        vadCalibrationMs: 2200,
        duplicateWindowMs: 15000,
        ttsRate: -2,
        normalizeTargetRms: 0.06,
        normalizeMaxGain: 10,
      };
    default:
      return {
        incomingSilenceMs: 580,
        outgoingSilenceMs: 520,
        incomingMinSpeechMs: 140,
        outgoingMinSpeechMs: 220,
        minSpeechRms: 0.003,
        vadMultiplier: 3.2,
        vadCalibrationMs: 1800,
        duplicateWindowMs: 10000,
        ttsRate: -1,
        normalizeTargetRms: 0.05,
        normalizeMaxGain: 8,
      };
  }
}
