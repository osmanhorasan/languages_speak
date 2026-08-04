import { createRequire } from "module";
import { ensureSherpaDllPath } from "./sherpaPathFix.js";
import {
  mapLanguageToSherpa,
  resolveSherpaModelPaths,
  type SherpaTransducerPaths,
} from "./sherpaModels.js";

ensureSherpaDllPath();

const require = createRequire(import.meta.url);
const { OnlineRecognizer } = require("sherpa-onnx-node") as {
  OnlineRecognizer: new (config: Record<string, unknown>) => SherpaRecognizer;
};

interface SherpaRecognizer {
  createStream(): SherpaStream;
  isReady(stream: SherpaStream): boolean;
  decode(stream: SherpaStream): void;
  reset(stream: SherpaStream): void;
  getResult(stream: SherpaStream): { text?: string };
}

interface SherpaStream {
  acceptWaveform(obj: { samples: Float32Array; sampleRate: number }): void;
  inputFinished(): void;
}

const recognizerPool = new Map<string, SherpaRecognizer>();

function sherpaProvider(): string {
  const mode = (process.env.SHERPA_PROVIDER ?? "cpu").toLowerCase();
  return mode === "cuda" ? "cuda" : "cpu";
}

function sherpaThreads(): number {
  return Number(process.env.SHERPA_THREADS) || 4;
}

function buildRecognizerConfig(paths: SherpaTransducerPaths): Record<string, unknown> {
  return {
    featConfig: {
      sampleRate: 16000,
      featureDim: 80,
    },
    modelConfig: {
      transducer: {
        encoder: paths.encoder,
        decoder: paths.decoder,
        joiner: paths.joiner,
      },
      tokens: paths.tokens,
      numThreads: sherpaThreads(),
      provider: sherpaProvider(),
    },
    decodingMethod: "greedy_search",
    maxActivePaths: 4,
    enableEndpoint: false,
  };
}

function getRecognizer(languageCode: string): SherpaRecognizer {
  const lang = mapLanguageToSherpa(languageCode);
  const cached = recognizerPool.get(lang);
  if (cached) return cached;

  const paths = resolveSherpaModelPaths(lang);
  if (!paths) {
    throw new Error(`Sherpa ${lang.toUpperCase()} modeli kurulu değil. Kurulum panelinden indirin.`);
  }

  const recognizer = new OnlineRecognizer(buildRecognizerConfig(paths));
  recognizerPool.set(lang, recognizer);
  return recognizer;
}

export class SherpaStreamSession {
  private readonly recognizer: SherpaRecognizer;
  private readonly stream: SherpaStream;
  private utteranceStart = Date.now();
  private lastPartial = "";

  constructor(languageCode: string) {
    this.recognizer = getRecognizer(languageCode);
    this.stream = this.recognizer.createStream();
    this.utteranceStart = Date.now();
  }

  acceptChunk(samples: Float32Array): { partial?: string; ms: number } {
    this.stream.acceptWaveform({ samples, sampleRate: 16000 });
    while (this.recognizer.isReady(this.stream)) {
      this.recognizer.decode(this.stream);
    }

    const text = (this.recognizer.getResult(this.stream).text ?? "").trim();
    const ms = Date.now() - this.utteranceStart;
    if (text && text !== this.lastPartial) {
      this.lastPartial = text;
      return { partial: text, ms };
    }
    return { ms };
  }

  finalize(): { text: string; ms: number; audioMs: number } {
    const t0 = Date.now();
    // Kuyruk dolgusu: transducer son kelimeyi çözmek için ek bağlam (trailing silence) ister.
    // Bu olmadan cümlenin son 1-2 hecesi/harfi düşer.
    const tailPadding = new Float32Array(Math.round(16000 * 0.5));
    this.stream.acceptWaveform({ samples: tailPadding, sampleRate: 16000 });
    this.stream.inputFinished();
    while (this.recognizer.isReady(this.stream)) {
      this.recognizer.decode(this.stream);
    }
    const text = (this.recognizer.getResult(this.stream).text ?? "").trim();
    return {
      text,
      ms: Date.now() - t0,
      audioMs: Date.now() - this.utteranceStart,
    };
  }

  reset(): void {
    this.recognizer.reset(this.stream);
    this.lastPartial = "";
    this.utteranceStart = Date.now();
  }
}

export function initSherpa(): void {
  ensureSherpaDllPath();
}

export function isSherpaAvailable(languageCode: string): boolean {
  const lang = mapLanguageToSherpa(languageCode);
  return resolveSherpaModelPaths(lang) !== null;
}

export function warmSherpaRecognizer(languageCode: string): void {
  if (!isSherpaAvailable(languageCode)) return;
  getRecognizer(languageCode);
}
