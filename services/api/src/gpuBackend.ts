import os from "os";

export interface GpuInfo {
  device: string;
  providers: string[];
  mode: string;
  executionProviders?: string[];
  fallbackReason?: string;
}

let cachedInfo: GpuInfo | null = null;

function nodeMajor(): number {
  return Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
}

function translationMode(): string {
  return (
    process.env.TRANSLATION_DEVICE ??
    process.env.SHERPA_PROVIDER ??
    process.env.WHISPER_DEVICE ??
    "cpu"
  ).toLowerCase();
}

function shouldSkipNativeOrt(mode: string): boolean {
  if (mode === "wasm") return true;
  if (nodeMajor() > 22) {
    console.warn(
      `Node.js ${process.versions.node}: onnxruntime-node uyumsuz, ceviri Google fallback veya Node 20 LTS kullanin.`
    );
    return true;
  }
  return false;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function configureOnnxBackend(env: any): Promise<GpuInfo> {
  const mode = translationMode();

  // onnxruntime-node .wasm ayarlarina dokunma — sherpa-onnx ile cakisir.
  if (mode === "cpu" || shouldSkipNativeOrt(mode)) {
    cachedInfo = {
      device: mode === "wasm" ? "fallback-only" : "cpu-ort-node",
      providers: mode === "wasm" ? [] : ["cpu"],
      mode,
      fallbackReason:
        mode === "wasm"
          ? "TRANSLATION_DEVICE=wasm: MarianMT devre disi, Google ceviri kullanilir"
          : undefined,
    };
    console.log(
      mode === "wasm"
        ? "Ceviri: Google fallback (sherpa uyumlulugu)"
        : "Ceviri ONNX: onnxruntime-node (cpu, wasm ayari yok)"
    );
    return cachedInfo;
  }

  try {
    const ortModule = await import("onnxruntime-node");
    const ort = ortModule.default ?? ortModule;
    env.backends.onnx = ort;

    const ortAny = ort as {
      env?: { availableProviders?: string[] };
      getAvailableProviders?: () => string[];
    };

    const providers: string[] =
      ortAny.env?.availableProviders ?? ortAny.getAvailableProviders?.() ?? [];

    const hasCuda = providers.some((p) => /cuda/i.test(String(p)));

    if (mode === "gpu" && !hasCuda) {
      console.warn("TRANSLATION_DEVICE=gpu ancak CUDA bulunamadi. CPUExecutionProvider kullaniliyor.");
    }

    if ((mode === "gpu" || mode === "auto") && hasCuda) {
      cachedInfo = {
        device: "cuda",
        providers,
        mode,
        executionProviders: ["CUDAExecutionProvider", "CPUExecutionProvider"],
      };
      console.log("Ceviri ONNX: CUDAExecutionProvider");
      return cachedInfo;
    }

    cachedInfo = { device: "cpu-ort", providers, mode };
    console.log("Ceviri ONNX: CPUExecutionProvider");
    return cachedInfo;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    cachedInfo = {
      device: "fallback-only",
      providers: [],
      mode,
      fallbackReason: message,
    };
    console.warn("onnxruntime-node yuklenemedi, Google ceviri fallback:", message);
    return cachedInfo;
  }
}

export function getGpuInfo(): GpuInfo {
  return (
    cachedInfo ?? {
      device: "unknown",
      providers: [],
      mode: translationMode(),
    }
  );
}
