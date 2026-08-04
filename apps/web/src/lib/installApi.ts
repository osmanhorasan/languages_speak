import { apiUrl } from "@/lib/apiClient";

export type InstallStepStatus = "pending" | "running" | "done" | "skipped" | "error";

export interface InstallStep {
  id: string;
  label: string;
  status: InstallStepStatus;
  percent: number;
}

export interface InstallLogLine {
  ts: number;
  message: string;
  level: "info" | "warn" | "error";
}

export interface InstallEnvironment {
  nodeVersion: string;
  nodeBundled: boolean;
  nodeBundledVersion: string | null;
  nodeRuntimeReady: boolean;
  nodeModules: boolean;
  distBuilt: boolean;
  vbcable: boolean;
  projectRoot: string;
}

export interface InstallProgress {
  id: string | null;
  status: "idle" | "running" | "done" | "error";
  overallPercent: number;
  currentStepId: string | null;
  currentStepLabel: string;
  steps: InstallStep[];
  logs: InstallLogLine[];
  error: string | null;
  result: InstallEnvironment | null;
}

export interface InstallStartOptions {
  installNode?: boolean;
  installVbcable?: boolean;
  installDeps?: boolean;
  runBuild?: boolean;
  preloadSherpa?: boolean;
}

export async function fetchInstallEnvironment(): Promise<InstallEnvironment> {
  const res = await fetch(apiUrl("/api/install/environment"));
  if (!res.ok) throw new Error("Kurulum ortamı okunamadı");
  return res.json();
}

export async function fetchInstallProgress(): Promise<InstallProgress> {
  const res = await fetch(apiUrl("/api/install/progress"));
  if (!res.ok) throw new Error("Kurulum durumu alınamadı");
  return res.json();
}

export async function startInstall(options: InstallStartOptions): Promise<InstallProgress> {
  const res = await fetch(apiUrl("/api/install/start"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(options),
  });
  const data = (await res.json()) as InstallProgress & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Kurulum başlatılamadı");
  return data;
}

export function subscribeInstallProgress(onUpdate: (state: InstallProgress) => void): () => void {
  const es = new EventSource(apiUrl("/api/install/stream"));

  es.onmessage = (event) => {
    try {
      onUpdate(JSON.parse(event.data) as InstallProgress);
    } catch {
      /* ignore */
    }
  };

  return () => es.close();
}
