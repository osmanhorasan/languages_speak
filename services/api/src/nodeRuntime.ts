import fs from "fs";
import path from "path";
import { MONOREPO_ROOT, RUNTIME_NODE_DIR } from "./paths.js";

export { MONOREPO_ROOT as PROJECT_ROOT };

export function getBundledNodeExe(): string | null {
  if (process.platform !== "win32") return null;
  const direct = path.join(RUNTIME_NODE_DIR, "node.exe");
  if (fs.existsSync(direct)) return direct;

  if (!fs.existsSync(RUNTIME_NODE_DIR)) return null;
  for (const entry of fs.readdirSync(RUNTIME_NODE_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const nested = path.join(RUNTIME_NODE_DIR, entry.name, "node.exe");
    if (fs.existsSync(nested)) return nested;
  }
  return null;
}

export function getBundledNpmCmd(): string | null {
  const nodeExe = getBundledNodeExe();
  if (!nodeExe) return null;
  const dir = path.dirname(nodeExe);
  const npm = path.join(dir, process.platform === "win32" ? "npm.cmd" : "npm");
  return fs.existsSync(npm) ? npm : null;
}

export function getNodeRuntimeInfo() {
  const bundledExe = getBundledNodeExe();
  const bundled = Boolean(bundledExe);
  return {
    ready: true,
    systemVersion: process.version,
    bundled,
    bundledPath: bundledExe,
    runtimeDir: RUNTIME_NODE_DIR,
    usesBundledForNpm: Boolean(getBundledNpmCmd()),
  };
}

export function resolveNpmCommand(): string {
  return getBundledNpmCmd() ?? (process.platform === "win32" ? "npm.cmd" : "npm");
}

export function resolveNodeCommand(): string {
  return getBundledNodeExe() ?? process.execPath;
}
