import { apiUrl } from "../apiClient";
import type { SherpaLangKey } from "@languages-speak/shared";

export interface SherpaModelInfo {
  lang: SherpaLangKey;
  label: string;
  hint: string;
  sizeMb: number;
  installed: boolean;
  path: string | null;
}

export interface SherpaStatus {
  ready: boolean;
  models: SherpaModelInfo[];
  provider: string;
  threads: number;
}

export async function fetchSherpaStatus(): Promise<SherpaStatus> {
  const res = await fetch(apiUrl("/api/stt/status"));
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Sherpa durumu alınamadı");
  return data as SherpaStatus;
}

export async function installSherpaModels(): Promise<SherpaStatus> {
  const res = await fetch(apiUrl("/api/stt/install"), { method: "POST" });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Sherpa kurulumu başarısız");
  return (data.status ?? data) as SherpaStatus;
}

function wsBaseUrl(): string {
  const apiBase = import.meta.env.VITE_API_URL?.replace(/\/$/, "");
  if (apiBase) {
    const parsed = new URL(apiBase);
    const proto = parsed.protocol === "https:" ? "wss:" : "ws:";
    return `${proto}//${parsed.host}`;
  }
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}`;
}

export function sttStreamWsUrl(): string {
  return `${wsBaseUrl()}/api/stt/stream`;
}
