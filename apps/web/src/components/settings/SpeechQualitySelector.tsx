import { SPEECH_QUALITY_OPTIONS } from "@/lib/audio/speechQuality";
import type { SpeechQualityPreset } from "@/lib/audio/speechQuality";
import { useAppStore } from "@/store/appStore";

export function SpeechQualitySelector() {
  const speechQuality = useAppStore((s) => s.speechQuality);
  const setSpeechQuality = useAppStore((s) => s.setSpeechQuality);
  const sessionActive = useAppStore((s) => s.sessionActive);

  const hint = SPEECH_QUALITY_OPTIONS.find((o) => o.value === speechQuality)?.hint;

  return (
    <div className="speech-quality-selector">
      <label className="field">
        <span>Ses algılama kalitesi</span>
        <select
          value={speechQuality}
          disabled={sessionActive}
          onChange={(e) => setSpeechQuality(e.target.value as SpeechQualityPreset)}
        >
          {SPEECH_QUALITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} — {option.hint}
            </option>
          ))}
        </select>
      </label>
      {hint && (
        <p className="hint tip-note">
          Doğru mod: cümle sonlarını daha uzun dinler, sesi normalize eder, TTS biraz yavaşlatır.
          Yanlış tanıma devam ederse Whisper modelini <strong>Base</strong> veya <strong>Small</strong> yapın.
        </p>
      )}
    </div>
  );
}
