import { spawn, type ChildProcess } from "child_process";
import path from "path";
import { MONOREPO_ROOT } from "./paths.js";

let installProcess: ChildProcess | null = null;

export function isSherpaInstallRunning(): boolean {
  return installProcess !== null && installProcess.exitCode === null;
}

function runScript(
  scriptPath: string,
  onLog?: (line: string, level: string) => void
): Promise<number> {
  return new Promise((resolve, reject) => {
    installProcess = spawn(
      "powershell.exe",
      ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
      { cwd: MONOREPO_ROOT, windowsHide: true }
    );

    installProcess.stdout?.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) onLog?.(line.trim(), "info");
      }
    });

    installProcess.stderr?.on("data", (chunk: Buffer) => {
      for (const line of chunk.toString().split(/\r?\n/)) {
        if (line.trim()) onLog?.(line.trim(), "warn");
      }
    });

    installProcess.on("error", (err) => {
      installProcess = null;
      reject(err);
    });

    installProcess.on("close", (code) => {
      installProcess = null;
      resolve(code ?? 1);
    });
  });
}

export async function runSherpaInstall(
  onLog?: (line: string, level: string) => void
): Promise<number> {
  if (isSherpaInstallRunning()) {
    throw new Error("Sherpa kurulumu zaten devam ediyor");
  }

  const sttScript = path.join(MONOREPO_ROOT, "installer", "scripts", "Install-SherpaOnnx.ps1");
  const ttsScript = path.join(MONOREPO_ROOT, "installer", "scripts", "Install-SherpaTts.ps1");

  const sttCode = await runScript(sttScript, onLog);
  if (sttCode !== 0) return sttCode;

  // STT bittikten sonra offline TTS seslerini de indir.
  const ttsCode = await runScript(ttsScript, onLog);
  if (ttsCode !== 0) return ttsCode;

  // Whisper + NLLB (opsiyonel; basarisiz olsa da devam).
  const whisperNllb = path.join(MONOREPO_ROOT, "installer", "scripts", "Install-WhisperNllb.ps1");
  try {
    await runScript(whisperNllb, onLog);
  } catch (err) {
    onLog?.(`Whisper/NLLB kurulum atlandi: ${String(err)}`, "warn");
  }
  return 0;
}
