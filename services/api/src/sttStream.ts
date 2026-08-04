import type { Server } from "http";
import { WebSocketServer, type WebSocket } from "ws";
import { SherpaStreamSession, isSherpaAvailable } from "./sherpaOnnx.js";

interface SttClientMessage {
  type?: string;
  lang?: string;
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachSttWebSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ server, path: "/api/stt/stream" });

  wss.on("connection", (ws) => {
    let session: SherpaStreamSession | null = null;
    let lang = "en";

    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        if (!isSherpaAvailable(lang)) {
          sendJson(ws, {
            type: "error",
            message: `Sherpa ${lang.toUpperCase()} modeli hazır değil`,
          });
          return;
        }

        if (!session) {
          session = new SherpaStreamSession(lang);
        }

        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
        const aligned = buf.byteOffset % 4 === 0 ? buf : Buffer.from(buf);
        const samples = new Float32Array(
          aligned.buffer,
          aligned.byteOffset,
          aligned.byteLength / 4
        );

        const result = session.acceptChunk(samples);
        if (result.partial) {
          sendJson(ws, { type: "partial", text: result.partial, ms: result.ms });
        }
        return;
      }

      try {
        const msg = JSON.parse(data.toString()) as SttClientMessage;
        if (msg.type === "config") {
          lang = String(msg.lang ?? "en");
          session = null;
          if (!isSherpaAvailable(lang)) {
            sendJson(ws, {
              type: "error",
              message: `Sherpa ${lang.toUpperCase()} modeli hazır değil`,
            });
            return;
          }
          sendJson(ws, { type: "ready", lang });
          return;
        }

        if (msg.type === "utterance_end") {
          if (!session) {
            sendJson(ws, { type: "final", text: "", ms: 0 });
            return;
          }
          const { text, ms, audioMs } = session.finalize();
          sendJson(ws, { type: "final", text, ms, audioMs });
          session = new SherpaStreamSession(lang);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        sendJson(ws, { type: "error", message });
      }
    });

    ws.on("error", () => {
      session = null;
    });
  });

  return wss;
}
