import { useAppStore } from "@/store/appStore";
import type { PipelineActivity } from "@/store/appStore";
import { labelPipelineStage } from "@/lib/audio/pipelineLabels";
import { estimateCostUsd, formatDuration } from "@/lib/constants";
import { listAudioInputDevices } from "@/lib/realtimeTranslation";
import { useEffect } from "react";

function statusBadge(status: string, error: string | null) {
  if (status === "running") return <span className="badge badge-running">● Aktif</span>;
  if (status === "error") return <span className="badge badge-error" title={error ?? ""}>● Hata</span>;
  if (status === "starting") return <span className="badge badge-idle">● Başlatılıyor</span>;
  return <span className="badge badge-idle">● Beklemede</span>;
}

export function SessionControls({
  onStart,
  onStop,
}: {
  onStart: () => void;
  onStop: () => void;
}) {
  const sessionActive = useAppStore((s) => s.sessionActive);
  const engine = useAppStore((s) => s.engine);
  const sessionSeconds = useAppStore((s) => s.sessionSeconds);
  const incomingStatus = useAppStore((s) => s.incomingStatus);
  const outgoingStatus = useAppStore((s) => s.outgoingStatus);
  const incomingError = useAppStore((s) => s.incomingError);
  const outgoingError = useAppStore((s) => s.outgoingError);
  const isSpeaking = useAppStore((s) => s.isSpeaking);
  const setIsSpeaking = useAppStore((s) => s.setIsSpeaking);
  const pushToTalk = useAppStore((s) => s.pushToTalk);
  const setPushToTalk = useAppStore((s) => s.setPushToTalk);
  const incomingCaptureMode = useAppStore((s) => s.incomingCaptureMode);
  const setIncomingCaptureMode = useAppStore((s) => s.setIncomingCaptureMode);
  const loopbackDeviceId = useAppStore((s) => s.loopbackDeviceId);
  const setLoopbackDeviceId = useAppStore((s) => s.setLoopbackDeviceId);
  const headphoneDeviceId = useAppStore((s) => s.headphoneDeviceId);
  const inputDevices = useAppStore((s) => s.inputDevices);
  const setInputDevices = useAppStore((s) => s.setInputDevices);
  const micInputLevel = useAppStore((s) => s.micInputLevel);
  const incomingInputLevel = useAppStore((s) => s.incomingInputLevel);
  const incomingActivity = useAppStore((s) => s.incomingActivity);
  const outgoingActivity = useAppStore((s) => s.outgoingActivity);
  const subtitleDrawerOpen = useAppStore((s) => s.subtitleDrawerOpen);
  const setSubtitleDrawerOpen = useAppStore((s) => s.setSubtitleDrawerOpen);

  useEffect(() => {
    listAudioInputDevices().then(setInputDevices);
  }, [setInputDevices]);

  return (
    <div className="panel panel--session session-controls">
      <div className="session-header">
        <div>
          <h3>Oturum</h3>
          {sessionActive && (
            <div className="session-meta">
              <span>{formatDuration(sessionSeconds)}</span>
              {engine === "openai" ? (
                <span className="cost">~${estimateCostUsd(sessionSeconds)} USD</span>
              ) : (
                <span className="cost-free">Yerel mod — $0</span>
              )}
            </div>
          )}
        </div>
        {!sessionActive ? (
          <button type="button" className="btn-start" onClick={onStart}>
            Çeviriyi Başlat
          </button>
        ) : (
          <div className="session-header__actions">
            {!subtitleDrawerOpen && (
              <button
                type="button"
                className="btn-secondary btn-compact"
                onClick={() => setSubtitleDrawerOpen(true)}
              >
                Altyazı
              </button>
            )}
            <button type="button" className="btn-stop" onClick={onStop}>
              Durdur
            </button>
          </div>
        )}
      </div>

      <div className="capture-mode">
        <strong>Konuşma modu (giden)</strong>
        <label className="capture-option">
          <input
            type="radio"
            name="speechMode"
            checked={!pushToTalk}
            onChange={() => setPushToTalk(false)}
            disabled={sessionActive}
          />
          <span>
            <b>Sürekli algılama</b> — Konuştukça otomatik algılar, susunca çevirir (butona gerek yok)
          </span>
        </label>
        <label className="capture-option">
          <input
            type="radio"
            name="speechMode"
            checked={pushToTalk}
            onChange={() => setPushToTalk(true)}
            disabled={sessionActive}
          />
          <span>
            <b>Bas-konuş</b> — Space tuşuna veya butona basılı tutarken konuşun
          </span>
        </label>
      </div>

      <div className="capture-mode">
        <strong>Gelen ses yakalama</strong>
        <label className="capture-option">
          <input
            type="radio"
            name="captureMode"
            checked={incomingCaptureMode === "cable"}
            onChange={() => setIncomingCaptureMode("cable")}
            disabled={sessionActive}
          />
          <span>
            <b>VB-Cable</b> — WhatsApp PC (sesler kapanmaz, ekran paylaşımı yok)
          </span>
        </label>
        {incomingCaptureMode === "cable" && (
          <>
            <label className="loopback-select">
              Yakalama cihazı (CABLE Output)
              <select
                value={loopbackDeviceId}
                onChange={(e) => setLoopbackDeviceId(e.target.value)}
                disabled={sessionActive}
              >
                <option value="">Otomatik (CABLE Output)</option>
                {inputDevices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || d.deviceId}
                  </option>
                ))}
              </select>
            </label>
            <p className="capture-warn">
              WhatsApp hoparlörü <strong>CABLE Input</strong> olmalı — BM3DA/kulaklık seçiliyse karşı taraf çevrilmeden duyulur.
            </p>
          </>
        )}
        <label className="capture-option">
          <input
            type="radio"
            name="captureMode"
            checked={incomingCaptureMode === "screen"}
            onChange={() => setIncomingCaptureMode("screen")}
            disabled={sessionActive}
          />
          <span>
            <b>Ekran paylaşımı</b> — Web sekmesi (sistem sesi paylaş; yerel ses kapanır)
          </span>
        </label>
      </div>

      <div className="grid-2 pipeline-status">
        <div>
          <strong>Gelen hat</strong>
          {statusBadge(incomingStatus, incomingError)}
          {sessionActive && (
            <PipelineActivityPanel activity={incomingActivity} />
          )}
          {incomingError && <p className="err">{incomingError}</p>}
        </div>
        <div>
          <strong>Giden hat</strong>
          {statusBadge(outgoingStatus, outgoingError)}
          {sessionActive && (
            <PipelineActivityPanel activity={outgoingActivity} />
          )}
          {outgoingError && <p className="err">{outgoingError}</p>}
        </div>
      </div>

      <p className="hint tip-note">
        {pushToTalk
          ? "Konuşmak için Space tuşuna veya aşağıdaki butona basılı tutun."
          : "Sürekli algılama açık — konuşmaya başlayın, sustuğunuzda otomatik çevrilir."}
      </p>

      {sessionActive && !headphoneDeviceId && (
        <p className="hint test-fail">
          Kulaklık seçilmedi — karşı tarafın çevirisini duyamazsınız. Ses cihazları sekmesinden
          fiziksel kulaklık seçin.
        </p>
      )}

      {sessionActive && incomingCaptureMode === "cable" && incomingInputLevel < 0.004 && (
        <p className="hint test-fail">
          Gelen ses algılanmıyor. WhatsApp&apos;ta <strong>Hoparlör → CABLE Input</strong> seçili
          olmalı; burada <strong>CABLE Output</strong> yakalanır. Ses testi: Ses cihazları sekmesi.
        </p>
      )}

      {sessionActive && (
        <div className="session-levels">
          <div className="session-level">
            <span>Mikrofon (giden)</span>
            <LevelBar level={micInputLevel} />
          </div>
          <div className="session-level">
            <span>Gelen ses (CABLE / ekran)</span>
            <LevelBar level={incomingInputLevel} />
          </div>
        </div>
      )}

      {sessionActive && pushToTalk && (
        <button
          type="button"
          className={`ptt-btn ${isSpeaking ? "active" : ""}`}
          onMouseDown={() => setIsSpeaking(true)}
          onMouseUp={() => setIsSpeaking(false)}
          onMouseLeave={() => setIsSpeaking(false)}
          onTouchStart={() => setIsSpeaking(true)}
          onTouchEnd={() => setIsSpeaking(false)}
        >
          {isSpeaking ? "Konuşuyorsunuz…" : "Basılı tut ve konuş"}
        </button>
      )}

      {sessionActive && !pushToTalk && (
        <div className="ptt-btn ptt-btn--continuous" aria-live="polite">
          {outgoingActivity.stage === "transcribing"
            ? "Dinleniyor…"
            : "Sürekli algılama aktif — konuşabilirsiniz"}
        </div>
      )}

      {sessionActive && (
        <p className="hint">
          Kulaklığınızda yalnızca <strong>karşıdan gelen çeviri</strong> duyulmalı. Kendi
          konuşmanız sanal mikrofona (CABLE Input) gider; geri yankı olursa Ses cihazlarını
          kontrol edin.
        </p>
      )}
    </div>
  );
}

function LevelBar({ level }: { level: number }) {
  const pct = Math.min(100, level * 800);
  return (
    <div className="level-bar">
      <div className="level-bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}

function PipelineActivityPanel({ activity }: { activity: PipelineActivity }) {
  const stageLabel = labelPipelineStage(activity.stage, activity.detail);
  const busy = activity.processing || activity.queueDepth > 0;

  return (
    <div className={`pipeline-activity ${busy ? "pipeline-activity--busy" : ""}`}>
      <div className="pipeline-activity__stage">{stageLabel}</div>
      {(activity.queueDepth > 0 || activity.processing) && (
        <div className="pipeline-activity__queue">
          Kuyruk: {activity.queueDepth}
          {activity.processing ? " · işleniyor" : ""}
        </div>
      )}
      {activity.timing && (
        <div className="pipeline-activity__timing">
          Tanıma {activity.timing.sttMs} ms · Çeviri {activity.timing.translateMs} ms · TTS{" "}
          {activity.timing.ttsMs} ms
        </div>
      )}
      {activity.statusMessage && (
        <div className="pipeline-activity__status">{activity.statusMessage}</div>
      )}
    </div>
  );
}

