import { useEffect, useState, type ReactNode } from "react";
import { SubtitleDrawer } from "@/components/SubtitleDrawer";
import { Sidebar, type NavSection } from "./Sidebar";
import { StatusBar } from "./StatusBar";

const NAV_META: Record<NavSection, { title: string; subtitle: string }> = {
  session: {
    title: "Oturum",
    subtitle: "Canlı çeviriyi başlatın, hat durumunu ve ses seviyelerini izleyin.",
  },
  language: {
    title: "Dil ve motor",
    subtitle: "Çeviri yönü, TTS sesi ve Whisper model ayarları.",
  },
  audio: {
    title: "Ses cihazları",
    subtitle: "Kulaklık, mikrofon ve VB-Cable yönlendirmesi.",
  },
  setup: {
    title: "Kurulum ve test",
    subtitle: "VB-Cable, bağımlılıklar ve ses yolu doğrulama.",
  },
  guide: {
    title: "Kullanım rehberi",
    subtitle: "WhatsApp, Zoom ve Meet için hızlı kurulum adımları.",
  },
};

export function AppShell({
  activeSection,
  onSectionChange,
  sessionActive,
  onOpenSetupWizard,
  children,
}: {
  activeSection: NavSection;
  onSectionChange: (section: NavSection) => void;
  sessionActive: boolean;
  onOpenSetupWizard: () => void;
  children: ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const meta = NAV_META[activeSection];

  useEffect(() => {
    setDrawerOpen(false);
  }, [activeSection]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  return (
    <div className="app-layout">
      <Sidebar
        active={activeSection}
        onNavigate={onSectionChange}
        sessionActive={sessionActive}
        onOpenSetupWizard={onOpenSetupWizard}
        className="app-layout__sidebar"
      />

      {drawerOpen && (
        <button
          type="button"
          className="app-layout__backdrop"
          aria-label="Menüyü kapat"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      <Sidebar
        active={activeSection}
        onNavigate={onSectionChange}
        sessionActive={sessionActive}
        onOpenSetupWizard={onOpenSetupWizard}
        className={`app-layout__drawer ${drawerOpen ? "app-layout__drawer--open" : ""}`}
        mobile
      />

      <SubtitleDrawer />

      <div className="app-layout__main">
        <header className="top-bar">
          <div className="top-bar__left">
            <button
              type="button"
              className="top-bar__menu-btn"
              aria-label="Menüyü aç"
              onClick={() => setDrawerOpen(true)}
            >
              <span aria-hidden>☰</span>
            </button>
            <div>
              <h1 className="top-bar__title">{meta.title}</h1>
              <p className="top-bar__subtitle">{meta.subtitle}</p>
            </div>
          </div>
          <div className="top-bar__right">
            {sessionActive && (
              <span className="badge badge-running top-bar__live">Canlı oturum</span>
            )}
            <StatusBar />
          </div>
        </header>

        <main className="page-content">{children}</main>
      </div>
    </div>
  );
}
