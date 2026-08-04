import { createRequire } from "module";
import path from "path";

/** Windows'ta sherpa-onnx DLL'lerinin yüklenmesi için PATH'e native paket dizinini ekler. */
export function ensureSherpaDllPath(): void {
  if (process.platform !== "win32") return;

  const require = createRequire(import.meta.url);
  const candidates = ["sherpa-onnx-win-x64", "sherpa-onnx-node"];

  for (const pkg of candidates) {
    try {
      const pkgJson = require.resolve(`${pkg}/package.json`);
      const binDir = path.dirname(pkgJson);
      const pathEnv = process.env.PATH ?? "";
      if (!pathEnv.toLowerCase().includes(binDir.toLowerCase())) {
        process.env.PATH = `${binDir};${pathEnv}`;
      }
      return;
    } catch {
      /* sonraki aday */
    }
  }
}
