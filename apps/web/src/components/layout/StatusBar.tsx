import { useEffect, useState } from "react";
import { apiUrl } from "@/lib/apiClient";

type ApiStatus = "checking" | "online" | "offline";

interface EngineSnap {
  whisper?: boolean;
  nllb?: boolean;
  edge?: boolean;
}

export function StatusBar() {
  const [status, setStatus] = useState<ApiStatus>("checking");
  const [engines, setEngines] = useState<EngineSnap>({});

  useEffect(() => {
    let cancelled = false;

    const check = async () => {
      try {
        const res = await fetch(apiUrl("/api/health"));
        if (!res.ok) throw new Error("offline");
        const data = (await res.json()) as {
          ok?: boolean;
          stt?: string;
          engines?: {
            stt?: { whisper?: { available?: boolean } };
            translate?: { nllb?: { available?: boolean } };
            tts?: { edge?: { onlinePreferred?: boolean } };
          };
        };
        if (cancelled) return;
        setStatus(data.ok ? "online" : "offline");
        setEngines({
          whisper: Boolean(data.engines?.stt?.whisper?.available),
          nllb: Boolean(data.engines?.translate?.nllb?.available),
          edge: Boolean(data.engines?.tts?.edge?.onlinePreferred),
        });
      } catch {
        if (!cancelled) setStatus("offline");
      }
    };

    void check();
    const id = setInterval(check, 20_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  if (status === "checking") {
    return <span className="badge badge-idle">API kontrol…</span>;
  }

  if (status === "online") {
    return (
      <span className="status-engines" title="Motor durumu">
        <span className="badge badge-online">● API hazır</span>
        {engines.edge && <span className="badge badge-version">Edge TTS</span>}
        {engines.whisper && <span className="badge badge-version">Whisper</span>}
        {engines.nllb && <span className="badge badge-version">NLLB</span>}
      </span>
    );
  }

  return (
    <span className="badge badge-offline" title="npm run start çalıştırın">
      ● API kapalı
    </span>
  );
}
