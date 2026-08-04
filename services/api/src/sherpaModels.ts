import fs from "fs";
import path from "path";
import type { SherpaLangKey } from "@languages-speak/shared";
import { SHERPA_MODELS } from "@languages-speak/shared";
import { SHERPA_EN_DIR, SHERPA_TR_DIR } from "./paths.js";

const EN_ARCHIVE_DIR = "sherpa-onnx-streaming-zipformer-en-2023-06-26";
const EN_ARCHIVE_DIR_LEGACY = "sherpa-onnx-streaming-zipformer-en-20M-2023-02-17";
const TR_KROKO_DIR = "kroko_64l";

export interface SherpaTransducerPaths {
  encoder: string;
  decoder: string;
  joiner: string;
  tokens: string;
  modelDir: string;
}

function listOnnxFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.name.endsWith(".onnx") || entry.name === "tokens.txt") {
        out.push(full);
      }
    }
  }
  return out;
}

/** int8 tercih et (hızlı + küçük; büyük modelde doğruluk yine yüksek). */
function pickOnnx(files: string[], kind: RegExp, exclude?: RegExp): string | undefined {
  const matches = files.filter(
    (f) =>
      kind.test(path.basename(f)) &&
      f.endsWith(".onnx") &&
      (!exclude || !exclude.test(path.basename(f)))
  );
  if (matches.length === 0) return undefined;
  return matches.find((f) => /int8/i.test(path.basename(f))) ?? matches[0];
}

function resolveTransducerInDir(dir: string): SherpaTransducerPaths | null {
  const files = listOnnxFiles(dir);
  const tokens = files.find((f) => f.endsWith("tokens.txt"));
  const encoder = pickOnnx(files, /encoder/i);
  const decoder = pickOnnx(files, /decoder/i, /encoder/i);
  const joiner = pickOnnx(files, /joiner/i);
  if (!tokens || !encoder || !decoder || !joiner) return null;
  return {
    encoder,
    decoder,
    joiner,
    tokens,
    modelDir: dir,
  };
}

function candidateDirs(lang: SherpaLangKey): string[] {
  if (lang === "en") {
    return [
      path.join(SHERPA_EN_DIR, EN_ARCHIVE_DIR),
      path.join(SHERPA_EN_DIR, EN_ARCHIVE_DIR_LEGACY),
      SHERPA_EN_DIR,
    ];
  }
  return [path.join(SHERPA_TR_DIR, TR_KROKO_DIR), SHERPA_TR_DIR];
}

export function resolveSherpaModelPaths(lang: SherpaLangKey): SherpaTransducerPaths | null {
  for (const dir of candidateDirs(lang)) {
    const resolved = resolveTransducerInDir(dir);
    if (resolved) return resolved;
  }
  return null;
}

export function isSherpaModelReady(lang: SherpaLangKey): boolean {
  return resolveSherpaModelPaths(lang) !== null;
}

export function mapLanguageToSherpa(languageCode: string): SherpaLangKey {
  return languageCode === "tr" ? "tr" : "en";
}

export function listSherpaModels() {
  return (["en", "tr"] as SherpaLangKey[]).map((lang) => ({
    lang,
    ...SHERPA_MODELS[lang],
    installed: isSherpaModelReady(lang),
    path: resolveSherpaModelPaths(lang)?.modelDir ?? null,
  }));
}

export function getSherpaStatus() {
  const models = listSherpaModels();
  return {
    ready: models.every((m) => m.installed),
    models,
    provider: (process.env.SHERPA_PROVIDER ?? "cpu").toLowerCase(),
    threads: Number(process.env.SHERPA_THREADS) || 4,
  };
}
