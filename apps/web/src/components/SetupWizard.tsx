import { useAppStore } from "@/store/appStore";
import { AudioSettings } from "@/components/settings/AudioSettings";
import { InstallPanel } from "@/components/wizard/InstallPanel";

const STEPS = [
  {
    title: "VB-Audio Virtual Cable & kurulum",
    body: "Aşağıdan tek tıkla VB-Cable, bağımlılıklar ve Whisper modelini kurabilirsiniz. İlerleme canlı gösterilir.",
    link: "https://vb-audio.com/Cable/",
  },
  {
    title: "Chrome veya Edge",
    body: "Mikrofon ve ses cihazı erişimi için Chromium tabanlı tarayıcı kullanın.",
  },
  {
    title: "Tamamen yerel mod",
    body: "Whisper + çeviri + Windows TTS bilgisayarınızda çalışır. İlk açılışta modeller indirilir (~150 MB).",
  },
  {
    title: "Ses cihazları",
    body: "Languages Speak cihazları otomatik seçilir — kulaklık, mikrofon ve CABLE ayarlarını doğrulayın.",
  },
];

export function SetupWizard({ onComplete }: { onComplete: () => void }) {
  const step = useAppStore((s) => s.wizardStep);
  const setWizardStep = useAppStore((s) => s.setWizardStep);
  const setSetupComplete = useAppStore((s) => s.setSetupComplete);
  const sessionActive = useAppStore((s) => s.sessionActive);

  const lastStep = STEPS.length - 1;
  const isLast = step === lastStep;
  const current = STEPS[step];

  const finish = () => {
    setSetupComplete(true);
    onComplete();
  };

  return (
    <div className="panel wizard">
      <div className="wizard-progress">
        {STEPS.map((_, i) => (
          <div key={i} className={`dot ${i <= step ? "active" : ""}`} title={`Adım ${i + 1}`} />
        ))}
      </div>
      <h2>{current.title}</h2>
      <p>{current.body}</p>
      {"link" in current && current.link && step !== 0 && (
        <a href={current.link} target="_blank" rel="noreferrer" className="link">
          İndir / Aç →
        </a>
      )}

      {step === 0 && <InstallPanel compact />}

      {step === lastStep && <AudioSettings disabled={sessionActive} />}

      <div className="wizard-actions">
        {step > 0 && (
          <button type="button" className="btn-secondary" onClick={() => setWizardStep(step - 1)}>
            Geri
          </button>
        )}
        {!isLast ? (
          <button type="button" className="btn-primary" onClick={() => setWizardStep(step + 1)}>
            İleri
          </button>
        ) : (
          <button type="button" className="btn-primary" onClick={finish}>
            Kurulumu Tamamla
          </button>
        )}
        <button type="button" className="btn-ghost" onClick={finish}>
          Atla
        </button>
      </div>
    </div>
  );
}
