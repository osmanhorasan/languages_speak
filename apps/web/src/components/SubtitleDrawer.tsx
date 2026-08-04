import { useEffect } from "react";
import { useAppStore } from "@/store/appStore";

function directionLabel(direction: "incoming" | "outgoing" | null) {
  if (direction === "incoming") return "Gelen";
  if (direction === "outgoing") return "Giden";
  return null;
}

export function SubtitleDrawer() {
  const sessionActive = useAppStore((s) => s.sessionActive);
  const isSpeaking = useAppStore((s) => s.isSpeaking);
  const open = useAppStore((s) => s.subtitleDrawerOpen);
  const setOpen = useAppStore((s) => s.setSubtitleDrawerOpen);
  const subtitles = useAppStore((s) => s.subtitles);
  const currentSource = useAppStore((s) => s.currentSource);
  const currentTranslated = useAppStore((s) => s.currentTranslated);
  const currentDirection = useAppStore((s) => s.currentDirection);
  const incomingActivity = useAppStore((s) => s.incomingActivity);

  useEffect(() => {
    if (!sessionActive) return;
    if (isSpeaking) {
      setOpen(true);
      return;
    }
    if (
      incomingActivity.stage === "transcribing" ||
      incomingActivity.stage === "translating"
    ) {
      setOpen(true);
    }
  }, [sessionActive, isSpeaking, incomingActivity.stage, setOpen]);

  if (!sessionActive) return null;

  const dir = directionLabel(currentDirection);
  const hasContent = Boolean(currentSource || currentTranslated || subtitles.length);

  return (
    <>
      {open && (
        <button
          type="button"
          className="subtitle-drawer__backdrop"
          aria-label="Altyazı panelini kapat"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        className={`subtitle-drawer ${open ? "subtitle-drawer--open" : ""}`}
        aria-label="Canlı altyazı"
        aria-hidden={!open}
      >
        <div className="subtitle-drawer__inner">
          <header className="subtitle-drawer__header">
            <div>
              <span className="subtitle-drawer__title">Canlı altyazı</span>
              {isSpeaking && (
                <span className="subtitle-drawer__ptt-hint">Konuşuyorsunuz</span>
              )}
            </div>
            <div className="subtitle-drawer__header-actions">
              {dir && (
                <span className={`subtitle-direction subtitle-direction--${currentDirection}`}>
                  {dir}
                </span>
              )}
              <button
                type="button"
                className="subtitle-drawer__close"
                aria-label="Kapat"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>
          </header>

          {!hasContent ? (
            <p className="subtitle-drawer__empty">
              Space veya bas-konuş ile konuşunca metin burada görünür.
            </p>
          ) : (
            <>
              {currentSource && (
                <div className="subtitle-line source">
                  <span className="label">Kaynak</span>
                  <p>{currentSource}</p>
                </div>
              )}
              {currentTranslated && (
                <div className="subtitle-line translated">
                  <span className="label">Çeviri</span>
                  <p>{currentTranslated}</p>
                </div>
              )}
              <div className="subtitle-history">
                {subtitles
                  .slice(-8)
                  .reverse()
                  .map((line) => (
                    <div key={line.id} className={`history-item history-item--${line.direction}`}>
                      <small>
                        {line.direction === "incoming" ? "Gelen" : "Giden"} · {line.source}
                      </small>
                      <strong>{line.translated}</strong>
                    </div>
                  ))}
              </div>
            </>
          )}
        </div>
      </aside>
    </>
  );
}
