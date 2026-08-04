import "./loadEnv.js";
import { initSherpa } from "./sherpaOnnx.js";
import { createServer } from "http";
import { createApp } from "./app.js";
import { initLocalAi } from "./localAi.js";
import { attachSttWebSocket } from "./sttStream.js";

const isProduction =
  process.env.NODE_ENV === "production" || process.argv.includes("--production");
const apiOnly = process.argv.includes("--api-only");

const PORT = Number(process.env.PORT) || 3001;
const app = createApp({ production: isProduction, serveClient: !apiOnly });
const server = createServer(app);

initSherpa();
attachSttWebSocket(server);

initLocalAi().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.warn("Çeviri/STT ön yükleme atlandı:", message);
});

server.listen(PORT, () => {
  const mode = isProduction ? "production" : "development";
  console.log(`Languages Speak API http://localhost:${PORT} [${mode}]`);
  console.log(`Sherpa STT WebSocket ws://localhost:${PORT}/api/stt/stream`);
  if (isProduction && !apiOnly) {
    console.log(`Uygulama: http://localhost:${PORT}`);
  } else if (apiOnly) {
    console.log("API-only modu aktif (static istemci servis edilmiyor).");
  } else {
    console.log(`Geliştirme arayüzü: http://localhost:5173 (Vite proxy → :${PORT})`);
  }
});
