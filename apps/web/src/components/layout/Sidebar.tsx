import { StatusBar } from "./StatusBar";

export type NavSection = "session" | "language" | "audio" | "setup" | "guide";

const NAV_ITEMS: { id: NavSection; label: string; hint: string }[] = [
  { id: "session", label: "Oturum", hint: "Başlat / durdur" },
  { id: "language", label: "Dil ve motor", hint: "TR ↔ EN" },
  { id: "audio", label: "Ses cihazları", hint: "CABLE / kulaklık" },
  { id: "setup", label: "Kurulum", hint: "VB-Cable / test" },
  { id: "guide", label: "Rehber", hint: "WhatsApp adımları" },
];

export function Sidebar({
  active,
  onNavigate,
  sessionActive,
  onOpenSetupWizard,
  className = "",
  mobile = false,
}: {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  sessionActive: boolean;
  onOpenSetupWizard: () => void;
  className?: string;
  mobile?: boolean;
}) {
  return (
    <aside
      className={`sidebar ${mobile ? "sidebar--drawer" : ""} ${className}`.trim()}
      aria-label={mobile ? "Mobil menü" : "Ana menü"}
    >
      <div className="sidebar__brand">
        <span className="sidebar__logo">LS</span>
        <div>
          <strong>Languages Speak</strong>
          <small>Canlı arama çevirisi</small>
        </div>
      </div>

      <nav className="sidebar__nav">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`sidebar__link ${active === item.id ? "sidebar__link--active" : ""}`}
            onClick={() => onNavigate(item.id)}
          >
            <span className="sidebar__link-label">{item.label}</span>
            <span className="sidebar__link-hint">{item.hint}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar__footer">
        {sessionActive && (
          <div className="sidebar__session-pill">
            <span className="sidebar__session-dot" />
            Oturum aktif
          </div>
        )}
        {!mobile && <StatusBar />}
        <button type="button" className="sidebar__ghost-btn" onClick={onOpenSetupWizard}>
          Kurulum sihirbazı
        </button>
        <span className="sidebar__version">v1.0</span>
      </div>
    </aside>
  );
}
