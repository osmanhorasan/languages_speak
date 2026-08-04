import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Languages Speak:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="app-shell error-boundary card">
          <h2>Beklenmeyen hata</h2>
          <p>{this.state.error.message}</p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Sayfayı yenile
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
