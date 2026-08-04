const API_BASE =
  import.meta.env.VITE_API_URL?.replace(/\/$/, "") ?? "";

export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function checkApiServer(): Promise<void> {
  const res = await fetch(apiUrl("/api/health"));
  if (!res.ok) {
    throw new Error(
      "API sunucusu yanıt vermiyor. Terminalde: npm run dev (veya npm run dev:api)"
    );
  }
  const data = (await res.json()) as { stt?: string; mode?: string };
  if (data.stt !== "sherpa-onnx-streaming") {
    throw new Error(
      "API sunucusu eski sürüm. Terminalde Ctrl+C → npm run dev ile yeniden başlatın."
    );
  }
}
