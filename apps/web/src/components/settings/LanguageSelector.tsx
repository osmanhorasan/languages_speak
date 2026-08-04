import { useAppStore } from "@/store/appStore";
import { getSpeechQualityConfig } from "@/lib/audio/speechQuality";
import { LANGUAGES } from "@/lib/constants";
import {
  fetchTtsBlob,
  fetchTtsModels,
  installTtsModel,
  playAudioToDevice,
  type SherpaTtsVoiceStatus,
} from "@/lib/free/freeApi";
import type { TtsVoiceGender } from "@/lib/constants";
import { useCallback, useEffect, useMemo, useState } from "react";

const GENDER_OPTIONS: { value: TtsVoiceGender; label: string }[] = [
  { value: "female", label: "Kadın" },
  { value: "male", label: "Erkek" },
];

function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();
}

export function LanguageSelector() {
  const incomingLang = useAppStore((s) => s.incomingLang);
  const outgoingLang = useAppStore((s) => s.outgoingLang);
  const outgoingVoiceGender = useAppStore((s) => s.outgoingVoiceGender);
  const incomingVoiceGender = useAppStore((s) => s.incomingVoiceGender);
  const setOutgoingVoiceGender = useAppStore((s) => s.setOutgoingVoiceGender);
  const setIncomingVoiceGender = useAppStore((s) => s.setIncomingVoiceGender);
  const speechQuality = useAppStore((s) => s.speechQuality);
  const setIncomingLang = useAppStore((s) => s.setIncomingLang);
  const setOutgoingLang = useAppStore((s) => s.setOutgoingLang);
  const sessionActive = useAppStore((s) => s.sessionActive);
  const headphoneDeviceId = useAppStore((s) => s.headphoneDeviceId);

  const [models, setModels] = useState<SherpaTtsVoiceStatus[]>([]);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState<"incoming" | "outgoing" | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const refreshModels = useCallback(async () => {
    try {
      setModels(await fetchTtsModels());
      setModelsError(null);
    } catch (err) {
      setModelsError(err instanceof Error ? err.message : "Model listesi alınamadı");
    }
  }, []);

  useEffect(() => {
    void refreshModels();
  }, [refreshModels]);

  const findVoice = useCallback(
    (lang: string, gender: TtsVoiceGender) =>
      models.find((m) => m.lang === lang && m.gender === gender),
    [models]
  );

  const handleInstall = useCallback(
    async (voiceId: SherpaTtsVoiceStatus["id"]) => {
      setInstallingId(voiceId);
      setModelsError(null);
      try {
        setModels(await installTtsModel(voiceId));
      } catch (err) {
        setModelsError(err instanceof Error ? err.message : "Model indirilemedi");
      } finally {
        setInstallingId(null);
      }
    },
    []
  );

  const preview = useCallback(
    async (direction: "incoming" | "outgoing") => {
      if (previewing || sessionActive) return;
      setPreviewing(direction);
      setPreviewError(null);
      try {
        const lang = direction === "incoming" ? incomingLang : outgoingLang;
        const gender = direction === "incoming" ? incomingVoiceGender : outgoingVoiceGender;
        const sample =
          lang === "tr"
            ? "Merhaba, bu bir ses önizleme testidir."
            : "Hello, this is a voice preview test.";
        const blob = await fetchTtsBlob(
          sample,
          lang,
          gender,
          getSpeechQualityConfig(speechQuality).ttsRate
        );
        await playAudioToDevice(blob, headphoneDeviceId || undefined, "headphone");
      } catch (err) {
        setPreviewError(String(err));
      } finally {
        setPreviewing(null);
      }
    },
    [
      headphoneDeviceId,
      incomingLang,
      incomingVoiceGender,
      outgoingLang,
      outgoingVoiceGender,
      previewing,
      sessionActive,
      speechQuality,
    ]
  );

  const missingVoices = useMemo(() => {
    const needed = [
      findVoice(outgoingLang, outgoingVoiceGender),
      findVoice(incomingLang, incomingVoiceGender),
    ].filter((v): v is SherpaTtsVoiceStatus => Boolean(v));
    return needed.filter((v) => !v.installed);
  }, [findVoice, incomingLang, incomingVoiceGender, outgoingLang, outgoingVoiceGender]);

  return (
    <div className="language-settings">
      <div className="grid-2">
        <label className="field">
          <span>Duyduğunuz çeviri dili (kulaklık)</span>
          <select
            value={incomingLang}
            disabled={sessionActive}
            onChange={(e) => setIncomingLang(e.target.value as typeof incomingLang)}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.flag} {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Karşı tarafa giden çeviri dili</span>
          <select
            value={outgoingLang}
            disabled={sessionActive}
            onChange={(e) => setOutgoingLang(e.target.value as typeof outgoingLang)}
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.flag} {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid-2">
        <div className="voice-gender-row">
          <label className="field">
            <span>Giden ses — karşı tarafın duyacağı ({languageLabel(outgoingLang)})</span>
            <select
              value={outgoingVoiceGender}
              disabled={sessionActive}
              onChange={(e) => setOutgoingVoiceGender(e.target.value as TtsVoiceGender)}
            >
              {GENDER_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn-secondary voice-preview-btn"
            disabled={sessionActive || previewing !== null}
            onClick={() => void preview("outgoing")}
          >
            {previewing === "outgoing" ? "Çalınıyor..." : "Önizle"}
          </button>
        </div>

        <div className="voice-gender-row">
          <label className="field">
            <span>Gelen ses — sizin duyacağınız ({languageLabel(incomingLang)})</span>
            <select
              value={incomingVoiceGender}
              disabled={sessionActive}
              onChange={(e) => setIncomingVoiceGender(e.target.value as TtsVoiceGender)}
            >
              {GENDER_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className="btn-secondary voice-preview-btn"
            disabled={sessionActive || previewing !== null}
            onClick={() => void preview("incoming")}
          >
            {previewing === "incoming" ? "Çalınıyor..." : "Önizle"}
          </button>
        </div>
      </div>

      {previewError && (
        <p className="hint test-fail">{previewError.replace(/^Error:\s*/, "")}</p>
      )}

      <div className="tts-models">
        <div className="tts-models__head">
          <span>Seslendirme: Online Edge neural · Offline Piper/MMS</span>
          <button
            type="button"
            className="btn-link"
            onClick={() => void refreshModels()}
            disabled={installingId !== null}
          >
            Yenile
          </button>
        </div>
        <p className="hint auto-hint">
          İnternet varken Microsoft Edge neural sesler (TR Emel/Ahmet, EN Jenny/Guy) kullanılır.
          Bağlantı yoksa aşağıdaki yerel modeller devreye girer.
        </p>
        {modelsError && <p className="hint test-fail">{modelsError}</p>}
        <ul className="tts-models__list">
          {models.map((m) => (
            <li key={m.id} className="tts-models__item">
              <span className="tts-models__label">{m.label}</span>
              {m.installed ? (
                <span className="badge badge--ok">Kurulu</span>
              ) : (
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  disabled={installingId !== null}
                  onClick={() => void handleInstall(m.id)}
                >
                  {installingId === m.id ? "İndiriliyor..." : `İndir (~${m.sizeMb} MB)`}
                </button>
              )}
            </li>
          ))}
        </ul>
        {missingVoices.length > 0 && (
          <p className="hint tip-note">
            Offline yedek eksik: {missingVoices.map((v) => v.label).join(", ")}. Yukarıdan
            indirin; online Edge-TTS çalışıyorsa sorun olmaz.
          </p>
        )}
      </div>
    </div>
  );
}
