import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchInstallEnvironment,
  fetchInstallProgress,
  startInstall,
  subscribeInstallProgress,
  type InstallEnvironment,
  type InstallProgress,
  type InstallStartOptions,
} from "@/lib/installApi";

async function detectCableInBrowser(): Promise<boolean> {
  try {
    await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.some(
      (d) => d.label && /cable (input|output)/i.test(d.label) && !/16ch/i.test(d.label)
    );
  } catch {
    return false;
  }
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Bekliyor",
  running: "Çalışıyor",
  done: "Tamam",
  skipped: "Atlandı",
  error: "Hata",
};

interface InstallPanelProps {
  compact?: boolean;
}

export function InstallPanel({ compact = false }: InstallPanelProps) {
  const [env, setEnv] = useState<InstallEnvironment | null>(null);
  const [browserCable, setBrowserCable] = useState<boolean | null>(null);
  const [progress, setProgress] = useState<InstallProgress | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const logRef = useRef<HTMLDivElement>(null);

  const [options, setOptions] = useState<InstallStartOptions>({
    installNode: true,
    installVbcable: true,
    installDeps: true,
    runBuild: false,
    preloadSherpa: true,
  });

  const refreshEnv = useCallback(async () => {
    const [serverEnv, cable] = await Promise.all([
      fetchInstallEnvironment(),
      detectCableInBrowser(),
    ]);
    setEnv(serverEnv);
    setBrowserCable(cable);
  }, []);

  useEffect(() => {
    void refreshEnv().catch((err) => setError(String(err instanceof Error ? err.message : err)));
    void fetchInstallProgress()
      .then((p) => {
        if (p.status === "running") {
          setProgress(p);
          setRunning(true);
        }
      })
      .catch(() => undefined);
  }, [refreshEnv]);

  useEffect(() => {
    const unsub = subscribeInstallProgress((state) => {
      setProgress(state);
      setRunning(state.status === "running");
      if (state.status === "done") void refreshEnv();
    });
    return unsub;
  }, [refreshEnv]);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight });
  }, [progress?.logs]);

  const handleStart = async () => {
    setError(null);
    setRunning(true);
    try {
      const state = await startInstall(options);
      setProgress(state);
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
      setRunning(false);
    }
  };

  const overall = progress?.overallPercent ?? 0;
  const status = progress?.status ?? "idle";

  return (
    <div className={`install-panel ${compact ? "compact" : ""}`}>
      <div className="install-env-grid">
        <EnvBadge
          ok={Boolean(env?.nodeRuntimeReady)}
          label={env?.nodeBundled ? "Node (taşınabilir)" : "Node (sistem)"}
        />
        <EnvBadge ok={Boolean(env?.vbcable)} label="VB-Cable (sistem)" />
        <EnvBadge ok={browserCable === true} label="CABLE (tarayıcı)" pending={browserCable === null} />
        <EnvBadge ok={Boolean(env?.nodeModules)} label="node_modules" />
        <EnvBadge ok={Boolean(env?.distBuilt)} label="Production build" />
      </div>

      {env && !env.nodeBundled && (
        <p className="install-meta tip-note">
          Son kullanıcı PC&apos;sinde Node/npm yoksa <strong>Taşınabilir Node.js</strong> adımını
          işaretleyin — <code>runtime/node</code> klasörüne indirilir; kurulum .exe ile birlikte
          gelebilir.
        </p>
      )}

      {env && (
        <p className="install-meta">
          Node {env.nodeVersion}
          {!compact && <> · {env.projectRoot}</>}
        </p>
      )}

      <div className="install-options">
        <label className="checklist-item">
          <input
            type="checkbox"
            checked={options.installNode !== false}
            disabled={running}
            onChange={(e) => setOptions((o) => ({ ...o, installNode: e.target.checked }))}
          />
          <span>Taşınabilir Node.js LTS indir (runtime/node — Node/npm gerekmez)</span>
        </label>
        <label className="checklist-item">
          <input
            type="checkbox"
            checked={Boolean(options.installVbcable)}
            disabled={running}
            onChange={(e) => setOptions((o) => ({ ...o, installVbcable: e.target.checked }))}
          />
          <span>VB-Cable kur (UAC / yönetici gerekebilir)</span>
        </label>
        <label className="checklist-item">
          <input
            type="checkbox"
            checked={options.installDeps !== false}
            disabled={running}
            onChange={(e) => setOptions((o) => ({ ...o, installDeps: e.target.checked }))}
          />
          <span>npm install</span>
        </label>
        <label className="checklist-item">
          <input
            type="checkbox"
            checked={Boolean(options.runBuild)}
            disabled={running}
            onChange={(e) => setOptions((o) => ({ ...o, runBuild: e.target.checked }))}
          />
          <span>npm run build (production)</span>
        </label>
        <label className="checklist-item">
          <input
            type="checkbox"
            checked={options.preloadSherpa !== false}
            disabled={running}
            onChange={(e) => setOptions((o) => ({ ...o, preloadSherpa: e.target.checked }))}
          />
          <span>Sherpa STT modellerini indir</span>
        </label>
      </div>

      {(running || status === "done" || status === "error") && progress && (
        <div className="install-live">
          <div className="install-overall">
            <div className="install-overall__bar">
              <div className="install-overall__fill" style={{ width: `${overall}%` }} />
            </div>
            <span className="install-overall__label">
              %{overall} — {progress.currentStepLabel || "Hazırlanıyor…"}
            </span>
          </div>

          <ul className="install-steps">
            {progress.steps.map((step) => (
              <li key={step.id} className={`install-step install-step--${step.status}`}>
                <div className="install-step__head">
                  <span>{step.label}</span>
                  <span>
                    {STATUS_LABELS[step.status] ?? step.status}
                    {step.status === "running" || step.status === "done" ? ` · %${step.percent}` : ""}
                  </span>
                </div>
                <div className="install-step__bar">
                  <div className="install-step__fill" style={{ width: `${step.percent}%` }} />
                </div>
              </li>
            ))}
          </ul>

          <div className="install-log" ref={logRef}>
            {progress.logs.map((line, i) => (
              <div
                key={`${line.ts}-${i}`}
                className={`install-log__line install-log__line--${line.level}`}
              >
                {line.message}
              </div>
            ))}
          </div>
        </div>
      )}

      {progress?.status === "done" && (
        <p className="auto-hint">
          Kurulum tamamlandı. VB-Cable yeni kurulduysa bilgisayarı yeniden başlatın ve tarayıcıyı
          yenileyin.
        </p>
      )}

      {error && <p className="field-error">{error}</p>}
      {progress?.error && <p className="field-error">{progress.error}</p>}

      <div className="install-actions">
        <button
          type="button"
          className="btn-primary"
          disabled={running}
          onClick={() => void handleStart()}
        >
          {running ? "Kurulum devam ediyor…" : "Kurulumu başlat"}
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={running}
          onClick={() => void refreshEnv()}
        >
          Durumu yenile
        </button>
      </div>
    </div>
  );
}

function EnvBadge({
  ok,
  label,
  pending = false,
}: {
  ok: boolean;
  label: string;
  pending?: boolean;
}) {
  return (
    <span className={`env-badge ${pending ? "pending" : ok ? "ok" : "warn"}`}>
      {pending ? "…" : ok ? "✓" : "○"} {label}
    </span>
  );
}
