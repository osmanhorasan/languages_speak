import { StatusBar } from "./StatusBar";

interface AppHeaderProps {
  subtitle: string;
}

export function AppHeader({ subtitle }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header__brand">
        <h1>Languages Speak</h1>
        <p>{subtitle}</p>
      </div>
      <div className="app-header__meta">
        <span className="badge badge-version">v1.0</span>
        <StatusBar />
      </div>
    </header>
  );
}
