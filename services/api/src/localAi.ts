import { translateGoogleFree } from "./translateFallback.js";
import { configureOnnxBackend, getGpuInfo } from "./gpuBackend.js";
import { MODELS_CACHE_DIR } from "./paths.js";
import { warmSherpaRecognizer } from "./sherpaOnnx.js";
import { isSherpaModelReady } from "./sherpaModels.js";
import { translateNllb } from "./nllbTranslate.js";

const TRANSLATION_MODELS: Record<string, string> = {
  "en|tr": "Xenova/opus-mt-en-tr",
  "tr|en": "Xenova/opus-mt-tr-en",
  "en|de": "Xenova/opus-mt-en-de",
  "de|en": "Xenova/opus-mt-de-en",
  "en|fr": "Xenova/opus-mt-en-fr",
  "fr|en": "Xenova/opus-mt-fr-en",
  "en|es": "Xenova/opus-mt-en-es",
  "es|en": "Xenova/opus-mt-es-en",
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const translators: Record<string, any> = {};
let backendReady: Promise<void> | null = null;
let transformersModule: typeof import("@xenova/transformers") | null = null;

/** Tekrar eden ifadeler için anında dönüş (greeting'ler sık tekrarlanır). */
const TRANSLATION_CACHE = new Map<string, string>();
const TRANSLATION_CACHE_MAX = 500;

/** Marian ön yüklemesi kalıcı başarısızsa tekrar deneyip log spam'i yapma. */
const failedMarianDirections = new Set<string>();

function cacheKey(source: string, target: string, text: string): string {
  return `${source}|${target}|${text}`;
}

function readCache(source: string, target: string, text: string): string | undefined {
  return TRANSLATION_CACHE.get(cacheKey(source, target, text));
}

function writeCache(source: string, target: string, text: string, translated: string): void {
  const key = cacheKey(source, target, text);
  if (TRANSLATION_CACHE.has(key)) TRANSLATION_CACHE.delete(key);
  TRANSLATION_CACHE.set(key, translated);
  if (TRANSLATION_CACHE.size > TRANSLATION_CACHE_MAX) {
    const oldest = TRANSLATION_CACHE.keys().next().value;
    if (oldest !== undefined) TRANSLATION_CACHE.delete(oldest);
  }
}

async function getTransformers() {
  if (!transformersModule) {
    transformersModule = await import("@xenova/transformers");
    transformersModule.env.cacheDir = MODELS_CACHE_DIR;
    transformersModule.env.localModelPath = MODELS_CACHE_DIR;
    transformersModule.env.allowRemoteModels = true;
    if (process.env.HF_TOKEN) {
      (transformersModule.env as { HF_TOKEN?: string }).HF_TOKEN = process.env.HF_TOKEN;
    }
    await configureOnnxBackend(transformersModule.env);
  }
  return transformersModule;
}

async function ensureTranslationBackend(): Promise<void> {
  if (!backendReady) {
    backendReady = getTransformers().then(() => undefined);
  }
  await backendReady;
}

async function getTranslator(source: string, target: string) {
  const info = getGpuInfo();
  if (info.device === "fallback-only") {
    throw new Error("Yerel ceviri modeli devre disi (sherpa uyumlulugu)");
  }

  const { pipeline } = await getTransformers();
  const key = `${source}|${target}`;
  const modelId = TRANSLATION_MODELS[key];
  if (!modelId) {
    throw new Error(`Yerel çeviri ${source}→${target} desteklenmiyor. TR↔EN önerilir.`);
  }
  if (!translators[key]) {
    console.log(`Çeviri modeli yükleniyor: ${modelId}`);
    translators[key] = await pipeline("translation", modelId);
  }
  return translators[key];
}

export async function initLocalAi(): Promise<void> {
  if (isSherpaModelReady("en")) warmSherpaRecognizer("en");
  if (isSherpaModelReady("tr")) warmSherpaRecognizer("tr");
  await ensureTranslationBackend();
}

/**
 * En hızlı + tamamen ücretsiz çeviri:
 * 1) Önbellek
 * 2) Google ücretsiz (kısa timeout)
 * 3) Marian (çevrimdışı hafif yedek) — NLLB quality modunda
 */
export async function translateLocalFast(
  text: string,
  source: string,
  target: string
): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (source === target) return trimmed;

  const cached = readCache(source, target, trimmed);
  if (cached) return cached;

  try {
    const google = (await translateGoogleFree(trimmed, source, target, 1800)).trim();
    if (google) {
      writeCache(source, target, trimmed, google);
      return google;
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`Hızlı çeviri (Google) başarısız (${source}→${target}):`, message);
  }

  // Fast: Google yoksa Marian (hafif); NLLB quality yolunda.
  const offline = await translateMarianOffline(trimmed, source, target);
  if (offline) {
    writeCache(source, target, trimmed, offline);
    return offline;
  }
  return trimmed;
}

/**
 * Kaliteli yol: cache → Google → NLLB CT2 (GPU) → Marian.
 */
export async function translateLocalQuality(
  text: string,
  source: string,
  target: string
): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (source === target) return trimmed;

  const cached = readCache(source, target, trimmed);
  if (cached) return cached;

  try {
    const google = (await translateGoogleFree(trimmed, source, target, 2500)).trim();
    if (google) {
      writeCache(source, target, trimmed, google);
      return google;
    }
  } catch (err) {
    console.warn(`Çeviri (Google) başarısız (${source}→${target}):`, String(err));
  }

  try {
    const nllb = await translateNllb(trimmed, source, target);
    if (nllb) {
      writeCache(source, target, trimmed, nllb);
      return nllb;
    }
  } catch (err) {
    console.warn(`NLLB başarısız (${source}→${target}):`, String(err));
  }

  const offline = await translateMarianOffline(trimmed, source, target);
  if (offline) {
    writeCache(source, target, trimmed, offline);
    return offline;
  }
  return trimmed;
}

/** MarianMT tek seferde birden fazla cümleyi çevirince sonrakileri düşürür — cümlelere böl. */
export function splitIntoSentences(text: string): string[] {
  const matches = text.match(/[^.!?…]+[.!?…]+|\S[^.!?…]*$/g);
  if (!matches) return [text.trim()].filter(Boolean);
  return matches.map((s) => s.trim()).filter(Boolean);
}

async function runMarianTranslation(
  translator: (input: string) => Promise<unknown>,
  text: string
): Promise<string> {
  const result = await translator(text);
  const translated =
    typeof result === "string"
      ? result
      : ((result as { translation_text?: string }[])?.[0]?.translation_text ??
        (result as { translation_text?: string })?.translation_text ??
        "");
  return String(translated).trim();
}

/** Çevrimdışı yedek — Marian modeli, cümlelere bölerek (çok cümleyi düşürmesin). */
async function translateMarianOffline(
  text: string,
  source: string,
  target: string
): Promise<string> {
  const key = `${source}|${target}`;
  if (failedMarianDirections.has(key) || !TRANSLATION_MODELS[key]) return "";

  try {
    const translator = await getTranslator(source, target);
    const sentences = splitIntoSentences(text);

    if (sentences.length <= 1) {
      return await runMarianTranslation(translator, text);
    }
    const parts: string[] = [];
    for (const sentence of sentences) {
      const part = await runMarianTranslation(translator, sentence);
      if (part) parts.push(part);
    }
    return parts.join(" ").trim();
  } catch (err) {
    failedMarianDirections.add(key);
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`Yerel çeviri modeli kullanılamadı (${source}→${target}):`, message);
    return "";
  }
}

/** quality = Google→NLLB→Marian; fast = Google→Marian (kısa timeout). */
export async function translateLocal(
  text: string,
  source: string,
  target: string,
  mode: "fast" | "quality" = "quality"
): Promise<string> {
  return mode === "fast"
    ? translateLocalFast(text, source, target)
    : translateLocalQuality(text, source, target);
}

async function preloadDirection(source: string, target: string): Promise<void> {
  if (source === target) return;
  const key = `${source}|${target}`;
  if (failedMarianDirections.has(key) || !TRANSLATION_MODELS[key]) return;
  if (translators[key]) return;
  try {
    await getTranslator(source, target);
  } catch (err) {
    failedMarianDirections.add(key);
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`Çeviri modeli ön yüklenemedi (${source}→${target}):`, message);
  }
}

export async function preloadPair(source: string, target: string): Promise<void> {
  if (isSherpaModelReady(source === "tr" ? "tr" : "en")) {
    warmSherpaRecognizer(source);
  }
  if (isSherpaModelReady(target === "tr" ? "tr" : "en")) {
    warmSherpaRecognizer(target);
  }
  // Çeviri Google öncelikli olduğu için Marian ön yüklemesi bloklamaz (çevrimdışı yedek).
  void preloadDirection(source, target);
  void preloadDirection(target, source);
}

export { getGpuInfo };
