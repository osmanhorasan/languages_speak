import { spawn, type ChildProcess } from "child_process";
import fs from "fs";
import path from "path";
import type { Response } from "express";
import { MONOREPO_ROOT, WEB_DIST_DIR } from "./paths.js";
import { getNodeRuntimeInfo, resolveNpmCommand } from "./nodeRuntime.js";

export { MONOREPO_ROOT as PROJECT_ROOT };

const STEP_DEFS = [
  { id: "check", label: "Ortam kontrolü", weight: 5 },
  { id: "node", label: "Node.js runtime", weight: 18 },
  { id: "vbcable", label: "VB-Audio Virtual Cable", weight: 20 },
  { id: "deps", label: "Bağımlılıklar (npm install)", weight: 27 },
  { id: "build", label: "Production build", weight: 15 },
  { id: "sherpa", label: "Sherpa STT modelleri", weight: 15 },
];

type StepStatus = "pending" | "running" | "done" | "skipped" | "error";
type InstallStatus = "idle" | "running" | "done" | "error";

interface InstallStep {
  id: string;
  label: string;
  status: StepStatus;
  percent: number;
}

export interface InstallJobOptions {
  installNode: boolean;
  installVbcable: boolean;
  installDeps: boolean;
  runBuild: boolean;
  preloadSherpa: boolean;
}

export interface InstallProgressState {
  id: string | null;
  status: InstallStatus;
  overallPercent: number;
  currentStepId: string | null;
  currentStepLabel: string;
  steps: InstallStep[];
  logs: { ts: number; message: string; level: string }[];
  error: string | null;
  result: Awaited<ReturnType<typeof getInstallEnvironment>> | null;
  options: InstallJobOptions | null;
}

function npmCmd(): string {
  return resolveNpmCommand();
}

function psScript(name: string): string {
  return path.join(MONOREPO_ROOT, "installer", "scripts", name);
}

function spawnLogged(
  command: string,
  args: string[],
  options: Parameters<typeof spawn>[2],
  onLog?: (line: string, level: string) => void
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child: ChildProcess = spawn(command, args, {
      cwd: MONOREPO_ROOT,
      shell: process.platform === "win32",
      ...options,
    });

    child.stdout?.on("data", (chunk: Buffer) => {
      String(chunk)
        .split(/\r?\n/)
        .filter(Boolean)
        .forEach((line) => onLog?.(line, "info"));
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      String(chunk)
        .split(/\r?\n/)
        .filter(Boolean)
        .forEach((line) => onLog?.(line, "warn"));
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}

export async function runPowerShellScript(
  scriptName: string,
  onLog?: (line: string, level: string) => void
): Promise<number> {
  const scriptPath = psScript(scriptName);
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`Script bulunamadı: ${scriptName}`);
  }
  onLog?.(`PowerShell: ${scriptName}`, "info");
  return spawnLogged(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", scriptPath],
    {},
    onLog
  );
}

export async function testVbcableInstalled(): Promise<boolean> {
  const code = await runPowerShellScript("Test-VBCable.ps1");
  return code === 0;
}

async function readBundledNodeVersion(nodeExe: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(nodeExe, ["-v"], { shell: false });
    let out = "";
    child.stdout?.on("data", (c: Buffer) => {
      out += c;
    });
    child.on("close", () => resolve(out.trim() || null));
    child.on("error", () => resolve(null));
  });
}

export async function getInstallEnvironment() {
  const nodeRuntime = getNodeRuntimeInfo();
  const nodeModules = fs.existsSync(path.join(MONOREPO_ROOT, "node_modules"));
  const distBuilt = fs.existsSync(path.join(WEB_DIST_DIR, "index.html"));
  let vbcable = false;
  try {
    vbcable = await testVbcableInstalled();
  } catch {
    vbcable = false;
  }
  return {
    nodeVersion: nodeRuntime.systemVersion,
    nodeBundled: nodeRuntime.bundled,
    nodeBundledVersion: nodeRuntime.bundled
      ? await readBundledNodeVersion(nodeRuntime.bundledPath!)
      : null,
    nodeRuntimeReady: nodeRuntime.bundled || nodeRuntime.ready,
    nodeModules,
    distBuilt,
    vbcable,
    projectRoot: MONOREPO_ROOT,
  };
}

function createInitialSteps(): InstallStep[] {
  return STEP_DEFS.map((s) => ({
    id: s.id,
    label: s.label,
    status: "pending",
    percent: 0,
  }));
}

function computeOverall(steps: InstallStep[]): number {
  let total = 0;
  for (const def of STEP_DEFS) {
    const step = steps.find((s) => s.id === def.id);
    total += ((step?.percent ?? 0) / 100) * def.weight;
  }
  return Math.min(100, Math.round(total));
}

class InstallJob {
  id: string;
  options: InstallJobOptions;
  listeners: Array<(state: InstallProgressState) => void>;
  status: InstallStatus = "running";
  steps: InstallStep[];
  overallPercent = 0;
  currentStepId: string | null = null;
  currentStepLabel = "";
  logs: InstallProgressState["logs"] = [];
  error: string | null = null;
  result: InstallProgressState["result"] = null;

  constructor(options: InstallJobOptions, listeners: InstallJob["listeners"]) {
    this.id = `install-${Date.now()}`;
    this.options = options;
    this.listeners = listeners;
    this.steps = createInitialSteps();
  }

  getState(): InstallProgressState {
    return {
      id: this.id,
      status: this.status,
      overallPercent: this.overallPercent,
      currentStepId: this.currentStepId,
      currentStepLabel: this.currentStepLabel,
      steps: this.steps,
      logs: this.logs.slice(-80),
      error: this.error,
      result: this.result,
      options: this.options,
    };
  }

  emit(): InstallProgressState {
    const state = this.getState();
    for (const fn of this.listeners) fn(state);
    return state;
  }

  log(message: string, level = "info"): void {
    this.logs.push({ ts: Date.now(), message, level });
    this.emit();
  }

  setStep(id: string, patch: Partial<InstallStep>): void {
    this.steps = this.steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
    this.overallPercent = computeOverall(this.steps);
    this.emit();
  }

  activeStep(id: string, label: string): void {
    this.currentStepId = id;
    this.currentStepLabel = label;
    this.setStep(id, {
      status: "running",
      percent: Math.max(this.steps.find((s) => s.id === id)?.percent ?? 0, 5),
    });
  }

  bumpStep(id: string, percent: number): void {
    const step = this.steps.find((s) => s.id === id);
    const next = Math.min(100, Math.max(step?.percent ?? 0, percent));
    this.setStep(id, { percent: next, status: "running" });
  }

  completeStep(id: string): void {
    this.setStep(id, { status: "done", percent: 100 });
  }

  skipStep(id: string, reason?: string): void {
    this.setStep(id, { status: "skipped", percent: 100 });
    if (reason) this.log(reason, "info");
  }

  failStep(id: string, message: string): void {
    this.setStep(id, {
      status: "error",
      percent: this.steps.find((s) => s.id === id)?.percent ?? 0,
    });
    this.status = "error";
    this.error = message;
    this.log(message, "error");
    this.emit();
  }

  async runNpm(args: string[], stepId: string): Promise<number> {
    let lineCount = 0;
    return spawnLogged(npmCmd(), args, {}, (line, level) => {
      this.log(line, level);
      lineCount += 1;
      this.bumpStep(stepId, Math.min(95, 10 + lineCount * 3));
    });
  }

  async run(): Promise<void> {
    try {
      const opts = this.options;

      this.activeStep("check", "Ortam kontrolü yapılıyor…");
      const env = await getInstallEnvironment();
      this.bumpStep("check", 40);
      this.log(`Node.js ${env.nodeVersion}`, "info");
      this.log(`Proje: ${env.projectRoot}`, "info");
      if (!env.nodeModules) this.log("node_modules henüz yok", "warn");
      if (env.nodeBundled) this.log(`Taşınabilir Node: ${env.nodeBundledVersion ?? "hazır"}`, "info");
      this.completeStep("check");

      if (opts.installNode) {
        this.activeStep("node", "Node.js runtime hazırlanıyor…");
        if (env.nodeBundled) {
          this.log("Taşınabilir Node zaten mevcut (runtime/node)", "info");
          this.completeStep("node");
        } else {
          this.bumpStep("node", 20);
          this.log("Node.js LTS indiriliyor (~50 MB, bir kez)…", "info");
          const code = await runPowerShellScript("Install-PortableNode.ps1", (line, level) =>
            this.log(line, level)
          );
          if (code !== 0) {
            this.failStep(
              "node",
              "Taşınabilir Node kurulamadı. İnternet bağlantısını kontrol edin veya nodejs.org LTS kurun."
            );
            return;
          }
          this.completeStep("node");
        }
      } else {
        this.skipStep("node", "Node runtime adımı atlandı");
      }

      if (opts.installVbcable) {
        this.activeStep("vbcable", "VB-Cable kontrol ediliyor…");
        if (env.vbcable) {
          this.log("VB-Cable zaten kurulu", "info");
          this.completeStep("vbcable");
        } else {
          this.bumpStep("vbcable", 20);
          this.log("VB-Cable kuruluyor (UAC onayı gerekebilir)…", "info");
          const code = await runPowerShellScript("Install-VBCable.ps1", (line, level) =>
            this.log(line, level)
          );
          this.bumpStep("vbcable", 90);
          if (code !== 0) {
            this.failStep(
              "vbcable",
              "VB-Cable kurulumu tamamlanamadı. Scripti Yönetici olarak çalıştırın."
            );
            return;
          }
          this.log("VB-Cable kuruldu — yeniden başlatma önerilir", "info");
          this.completeStep("vbcable");
        }
      } else {
        this.skipStep("vbcable", "VB-Cable adımı atlandı");
      }

      if (opts.installDeps) {
        this.activeStep("deps", "npm install çalışıyor…");
        const code = await this.runNpm(["install"], "deps");
        if (code !== 0) {
          this.failStep("deps", "npm install başarısız");
          return;
        }
        this.completeStep("deps");
      } else {
        this.skipStep("deps", "npm install atlandı");
      }

      if (opts.runBuild) {
        this.activeStep("build", "npm run build çalışıyor…");
        const code = await this.runNpm(["run", "build"], "build");
        if (code !== 0) {
          this.failStep("build", "Production build başarısız");
          return;
        }
        this.completeStep("build");
      } else {
        this.skipStep("build", "Build atlandı");
      }

      if (opts.preloadSherpa) {
        this.activeStep("sherpa", "Sherpa STT modelleri indiriliyor…");
        this.bumpStep("sherpa", 15);
        try {
          const { runSherpaInstall } = await import("./sherpaInstallService.js");
          const code = await runSherpaInstall((line, level) => this.log(line, level));
          if (code !== 0) {
            this.failStep("sherpa", "Sherpa model kurulumu başarısız");
            return;
          }
          this.bumpStep("sherpa", 100);
          this.completeStep("sherpa");
          this.log("Sherpa STT modelleri hazır", "info");
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          this.failStep("sherpa", `Sherpa yüklenemedi: ${message}`);
          return;
        }
      } else {
        this.skipStep("sherpa", "Sherpa ön yükleme atlandı");
      }

      this.status = "done";
      this.overallPercent = 100;
      this.currentStepLabel = "Kurulum tamamlandı";
      this.result = await getInstallEnvironment();
      this.log("Tüm seçili adımlar tamamlandı", "info");
      this.emit();
    } catch (err) {
      this.status = "error";
      this.error = err instanceof Error ? err.message : String(err);
      this.log(this.error, "error");
      this.emit();
    }
  }
}

let activeJob: InstallJob | null = null;
const subscribers = new Set<Response>();

function broadcast(state: InstallProgressState): void {
  const payload = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of subscribers) {
    try {
      res.write(payload);
    } catch {
      subscribers.delete(res);
    }
  }
}

export function subscribeInstallStream(res: Response): void {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  subscribers.add(res);
  if (activeJob) res.write(`data: ${JSON.stringify(activeJob.getState())}\n\n`);
  res.on("close", () => subscribers.delete(res));
}

export function getInstallProgress(): InstallProgressState {
  return (
    activeJob?.getState() ?? {
      id: null,
      status: "idle",
      overallPercent: 0,
      currentStepId: null,
      currentStepLabel: "",
      steps: createInitialSteps(),
      logs: [],
      error: null,
      result: null,
      options: null,
    }
  );
}

export async function startInstallJob(
  options: Partial<InstallJobOptions> = {}
): Promise<InstallProgressState> {
  if (activeJob?.status === "running") {
    throw new Error("Kurulum zaten devam ediyor");
  }

  const normalized: InstallJobOptions = {
    installNode: options.installNode !== false,
    installVbcable: Boolean(options.installVbcable),
    installDeps: options.installDeps !== false,
    runBuild: Boolean(options.runBuild),
    preloadSherpa: options.preloadSherpa !== false,
  };

  activeJob = new InstallJob(normalized, [(state) => broadcast(state)]);
  void activeJob.run();
  return activeJob.getState();
}

export function isInstallRunning(): boolean {
  return activeJob?.status === "running";
}
