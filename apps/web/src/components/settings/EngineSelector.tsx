import { useAppStore } from "@/store/appStore";

export function EngineSelector() {
  const engine = useAppStore((s) => s.engine);
  const setEngine = useAppStore((s) => s.setEngine);
  const sessionActive = useAppStore((s) => s.sessionActive);

  return (
    <label className="field engine-field">
      <span>Motor</span>
      <select
        value={engine}
        disabled={sessionActive}
        onChange={(e) => setEngine(e.target.value as "free" | "openai")}
      >
        <option value="free">Tamamen yerel (PC — limit yok)</option>
        <option value="openai">OpenAI Realtime (ücretli, daha hızlı)</option>
      </select>
      {engine === "free" && (
        <small className="engine-note">
          Sherpa streaming STT + çeviri + Windows TTS — API anahtarı gerekmez
        </small>
      )}
    </label>
  );
}
