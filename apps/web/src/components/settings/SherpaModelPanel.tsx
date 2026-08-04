import { useEffect, useState } from "react";
import {
  fetchSherpaStatus,
  installSherpaModels,
  type SherpaModelInfo,
  type SherpaStatus,
} from "@/lib/stt/sherpaApi";

interface SherpaModelPanelProps {
  disabled?: boolean;
}

export function SherpaModelPanel({ disabled = false }: SherpaModelPanelProps) {
  const [status, setStatus] = useState<SherpaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = async () => {
    const next = await fetchSherpaStatus();
    setStatus(next);
    return next;
  };

  useEffect(() => {
    let cancelled = false;
    void refresh()
      .catch((err) => {
        if (!cancelled) setError(String(err instanceof Error ? err.message : err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleInstall = async () => {
    setInstalling(true);
    setError(null);
    setMessage(null);
    try {
      const next = await installSherpaModels();
      setStatus(next);
      setMessage("Sherpa STT modelleri kuruldu.");
    } catch (err) {
      setError(String(err instanceof Error ? err.message : err));
    } finally {
      setInstalling(false);
    }
  };

  if (loading) {
    return <p className="auto-hint">Sherpa STT durumu yükleniyor…</p>;
  }

  const models = status?.models ?? [];

  return (
    <div className="sherpa-model-panel">
      <div className="sherpa-model-panel__header">
        <strong>Sherpa streaming STT</strong>
        {status?.ready ? (
          <span className="badge badge-running">Hazır</span>
        ) : (
          <span className="badge badge-idle">Kurulum gerekli</span>
        )}
      </div>

      <ul className="sherpa-model-list">
        {models.map((model: SherpaModelInfo) => (
          <li key={model.lang} className="sherpa-model-list__item">
            <span>
              {model.lang.toUpperCase()} — {model.label}
            </span>
            <span className={model.installed ? "text-ok" : "text-muted"}>
              {model.installed ? "✓ kurulu" : "eksik"}
            </span>
            <small>{model.hint}</small>
          </li>
        ))}
      </ul>

      {status && (
        <p className="auto-hint">
          Sağlayıcı: {status.provider} · iş parçacığı: {status.threads}
        </p>
      )}

      {!status?.ready && (
        <button
          type="button"
          className="btn-secondary"
          disabled={disabled || installing}
          onClick={() => void handleInstall()}
        >
          {installing ? "Modeller indiriliyor…" : "STT modellerini indir (~220 MB)"}
        </button>
      )}

      {message && <p className="auto-hint">{message}</p>}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}
