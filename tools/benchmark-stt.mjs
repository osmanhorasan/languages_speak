#!/usr/bin/env node
/**
 * Sherpa streaming STT benchmark — WS üzerinden PCM gönderir, final süresini loglar.
 *
 * Kullanım:
 *   node tools/benchmark-stt.mjs [wav-dosyasi] [dil]
 *
 * Örnek:
 *   node tools/benchmark-stt.mjs sample.wav tr
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import WebSocket from "ws";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_PORT = process.env.PORT || 3001;
const wavPath = process.argv[2] ?? path.join(__dirname, "sample-16k.wav");
const lang = process.argv[3] ?? "en";

function readWavPcm16(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.toString("ascii", 0, 4) !== "RIFF") {
    throw new Error("WAV dosyası bekleniyor");
  }
  const samples = new Float32Array((buf.length - 44) / 2);
  for (let i = 0; i < samples.length; i++) {
    const s = buf.readInt16LE(44 + i * 2);
    samples[i] = s / 32768;
  }
  return samples;
}

async function benchmark() {
  if (!fs.existsSync(wavPath)) {
    console.error(`WAV bulunamadı: ${wavPath}`);
    console.error("16 kHz mono WAV oluşturun veya yol verin.");
    process.exit(1);
  }

  const samples = readWavPcm16(wavPath);
  const durationSec = samples.length / 16000;
  console.log(`Dosya: ${wavPath}`);
  console.log(`Süre: ${durationSec.toFixed(2)} sn · Dil: ${lang}`);

  const ws = new WebSocket(`ws://127.0.0.1:${API_PORT}/api/stt/stream`);
  const t0 = Date.now();
  let finalMs = 0;
  let finalText = "";

  await new Promise((resolve, reject) => {
    ws.on("open", () => {
      ws.send(JSON.stringify({ type: "config", lang }));
    });
    ws.on("message", (data) => {
      const msg = JSON.parse(data.toString());
      if (msg.type === "ready") {
        const chunkSize = 3200;
        for (let i = 0; i < samples.length; i += chunkSize) {
          const chunk = samples.subarray(i, i + chunkSize);
          ws.send(Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength));
        }
        ws.send(JSON.stringify({ type: "utterance_end" }));
      }
      if (msg.type === "final") {
        finalMs = msg.ms ?? Date.now() - t0;
        finalText = msg.text ?? "";
        resolve(undefined);
      }
      if (msg.type === "error") {
        reject(new Error(msg.message ?? "STT hatası"));
      }
    });
    ws.on("error", reject);
  });

  ws.close();

  console.log("---");
  console.log(`Final metin: ${finalText}`);
  console.log(`STT süresi (sunucu): ${finalMs} ms`);
  console.log(`Toplam round-trip: ${Date.now() - t0} ms`);
  console.log(`Gerçek zaman faktörü: ${(finalMs / 1000 / durationSec).toFixed(2)}x`);
}

benchmark().catch((err) => {
  console.error(err);
  process.exit(1);
});
