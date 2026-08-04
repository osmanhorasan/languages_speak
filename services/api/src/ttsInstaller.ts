import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import { tmpdir } from "os";
import { promisify } from "util";
import { Readable } from "stream";
import {
  TTS_VOICES,
  PIPER_RELEASE_BASE,
  type TtsVoiceId,
} from "@languages-speak/shared";
import { SHERPA_TTS_DIR } from "./paths.js";
import { isTtsVoiceReady } from "./sherpaTtsModels.js";

const execFileAsync = promisify(execFile);

const installing = new Set<TtsVoiceId>();

async function downloadTo(url: string, dest: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`İndirme başarısız (${res.status}): ${url}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const fileStream = fs.createWriteStream(dest);
  const nodeStream = Readable.fromWeb(res.body as Parameters<typeof Readable.fromWeb>[0]);
  await new Promise<void>((resolve, reject) => {
    nodeStream.pipe(fileStream);
    nodeStream.on("error", reject);
    fileStream.on("error", reject);
    fileStream.on("finish", () => resolve());
  });
}

function tarExecutable(): string {
  const sys = path.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe");
  if (process.platform === "win32" && fs.existsSync(sys)) return sys;
  return "tar";
}

async function extractTarBz2(archive: string, destDir: string): Promise<void> {
  fs.mkdirSync(destDir, { recursive: true });
  await execFileAsync(tarExecutable(), ["-xjf", archive, "-C", destDir], {
    maxBuffer: 16 * 1024 * 1024,
  });
}

export function isTtsVoiceInstalling(voiceId: TtsVoiceId): boolean {
  return installing.has(voiceId);
}

export async function installTtsVoice(voiceId: TtsVoiceId): Promise<void> {
  if (!(voiceId in TTS_VOICES)) throw new Error(`Bilinmeyen ses: ${voiceId}`);
  if (isTtsVoiceReady(voiceId)) return;
  if (installing.has(voiceId)) {
    throw new Error(`${voiceId} zaten indiriliyor`);
  }

  installing.add(voiceId);
  try {
    const spec = TTS_VOICES[voiceId];
    const dest = path.join(SHERPA_TTS_DIR, voiceId);
    fs.mkdirSync(dest, { recursive: true });

    if (spec.engine === "vits-piper" && spec.archive) {
      const tmp = path.join(tmpdir(), `ls-tts-${spec.archive}`);
      await downloadTo(`${PIPER_RELEASE_BASE}/${spec.archive}`, tmp);
      await extractTarBz2(tmp, dest);
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* ignore */
      }
    } else if (spec.engine === "vits-mms" && spec.mmsBaseUrl) {
      await downloadTo(`${spec.mmsBaseUrl}/model.onnx`, path.join(dest, "model.onnx"));
      await downloadTo(`${spec.mmsBaseUrl}/tokens.txt`, path.join(dest, "tokens.txt"));
    } else {
      throw new Error(`${voiceId} için indirme yapılandırması eksik`);
    }

    if (!isTtsVoiceReady(voiceId)) {
      throw new Error(`${voiceId} kurulumu doğrulanamadı`);
    }
  } finally {
    installing.delete(voiceId);
  }
}
