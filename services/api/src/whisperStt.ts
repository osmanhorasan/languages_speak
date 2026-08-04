import { spawn } from "child_process";
import fs from "fs";
import { tmpdir } from "os";
import path from "path";
import { randomUUID } from "crypto";
import { API_SCRIPTS_DIR, WHISPER_CACHE_DIR } from "./paths.js";

let whisperChecked: boolean | null = null;
let lastDevice = process.env.WHISPER_DEVICE ?? "cuda";

function pythonCmd(): string {
  return process.env.PYTHON_PATH || process.env.PYTHON || "python";
}

function runPythonJson(script: string, payload: unknown, timeoutMs: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonCmd(), [script], {
      windowsHide: true,
      env: { ...process.env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("Python zaman aşımı"));
    }, timeoutMs);

    child.stdout.on("data", (c: Buffer) => {
      stdout += c.toString("utf8");
    });
    child.stderr.on("data", (c: Buffer) => {
      stderr += c.toString("utf8");
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop() ?? "";
      if (!line) {
        reject(new Error(stderr.trim() || `Python çıkış kodu ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(line));
      } catch {
        reject(new Error(`Geçersiz JSON: ${line.slice(0, 200)}`));
      }
    });
    child.stdin.write(JSON.stringify(payload), "utf8");
    child.stdin.end();
  });
}

/** Float32 mono PCM (-1..1) → 16-bit WAV buffer. */
export function encodePcm16Wav(samples: Float32Array, sampleRate = 16000): Buffer {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataSize, 40);
  let o = 44;
  for (let i = 0; i < samples.length; i++) {
    let s = samples[i];
    if (s > 1) s = 1;
    else if (s < -1) s = -1;
    buf.writeInt16LE(Math.round(s * 32767), o);
    o += 2;
  }
  return buf;
}

export function getWhisperDevice(): string {
  return lastDevice;
}

export function isWhisperAvailable(): boolean {
  if (process.env.WHISPER_DISABLED === "1") return false;
  if (whisperChecked !== null) return whisperChecked;
  const script = path.join(API_SCRIPTS_DIR, "whisper_transcribe.py");
  whisperChecked = fs.existsSync(script);
  return whisperChecked;
}

export async function transcribeWhisper(
  samples: Float32Array,
  language: string,
  sampleRate = 16000
): Promise<string | null> {
  if (!isWhisperAvailable()) return null;

  const wavPath = path.join(tmpdir(), `ls-whisper-${randomUUID()}.wav`);
  const script = path.join(API_SCRIPTS_DIR, "whisper_transcribe.py");
  fs.mkdirSync(WHISPER_CACHE_DIR, { recursive: true });
  fs.writeFileSync(wavPath, encodePcm16Wav(samples, sampleRate));

  try {
    const data = (await runPythonJson(
      script,
      {
        wavPath,
        language: language === "tr" ? "tr" : "en",
        model: process.env.WHISPER_MODEL || "large-v3-turbo",
        device: process.env.WHISPER_DEVICE || "cuda",
        computeType: process.env.WHISPER_COMPUTE || "float16",
        cacheDir: WHISPER_CACHE_DIR,
      },
      120_000
    )) as { ok?: boolean; text?: string; error?: string; device?: string };

    if (data.device) lastDevice = data.device;
    if (!data.ok) {
      console.warn("Whisper STT:", data.error ?? "başarısız");
      return null;
    }
    return (data.text ?? "").trim() || null;
  } catch (err) {
    console.warn("Whisper STT hata:", String(err));
    return null;
  } finally {
    try {
      fs.unlinkSync(wavPath);
    } catch {
      /* ignore */
    }
  }
}
