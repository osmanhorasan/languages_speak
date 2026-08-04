import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { API_SCRIPTS_DIR, NLLB_CACHE_DIR } from "./paths.js";

const CT2_DIR = path.join(NLLB_CACHE_DIR, "ct2-int8");

function pythonCmd(): string {
  return process.env.PYTHON_PATH || process.env.PYTHON || "python";
}

function runPythonJson(
  script: string,
  payload: unknown,
  timeoutMs: number,
  env?: NodeJS.ProcessEnv
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(pythonCmd(), [script], {
      windowsHide: true,
      env: { ...process.env, ...env },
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
    child.on("close", () => {
      clearTimeout(timer);
      const line = stdout.trim().split(/\r?\n/).filter(Boolean).pop() ?? "";
      if (!line) {
        reject(new Error(stderr.trim() || "NLLB boş çıktı"));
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

export function isNllbAvailable(): boolean {
  if (process.env.NLLB_DISABLED === "1") return false;
  const dir = getNllbModelDir();
  return (
    fs.existsSync(path.join(dir, "model.bin")) ||
    fs.existsSync(path.join(dir, "shared_vocabulary.json")) ||
    fs.existsSync(path.join(dir, "config.json"))
  );
}

export function getNllbModelDir(): string {
  return process.env.NLLB_MODEL_DIR || CT2_DIR;
}

/** NLLB-200 CT2 ile çeviri. Model yoksa veya hata olursa null. */
export async function translateNllb(
  text: string,
  source: string,
  target: string
): Promise<string | null> {
  const modelDir = getNllbModelDir();
  if (!fs.existsSync(modelDir)) return null;

  const script = path.join(API_SCRIPTS_DIR, "nllb_translate.py");
  if (!fs.existsSync(script)) return null;

  try {
    const data = (await runPythonJson(
      script,
      {
        text,
        source,
        target,
        modelDir,
        device: process.env.NLLB_DEVICE || "cuda",
      },
      60_000,
      {
        NLLB_MODEL_DIR: modelDir,
        HF_HOME: path.join(NLLB_CACHE_DIR, "hf"),
        TRANSFORMERS_CACHE: path.join(NLLB_CACHE_DIR, "hf"),
      }
    )) as { ok?: boolean; translated?: string; error?: string };

    if (!data.ok) {
      console.warn("NLLB:", data.error ?? "başarısız");
      return null;
    }
    return (data.translated ?? "").trim() || null;
  } catch (err) {
    console.warn("NLLB hata:", String(err));
    return null;
  }
}
