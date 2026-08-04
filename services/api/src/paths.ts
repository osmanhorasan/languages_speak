import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Monorepo kökü — services/api/src veya dist'ten üç seviye yukarı. */
export const MONOREPO_ROOT = path.resolve(__dirname, "../../..");

export const CACHE_DIR = path.join(MONOREPO_ROOT, ".cache");
export const MODELS_CACHE_DIR = path.join(CACHE_DIR, "models");
export const SHERPA_CACHE_DIR = path.join(CACHE_DIR, "sherpa");
export const SHERPA_EN_DIR = path.join(SHERPA_CACHE_DIR, "en");
export const SHERPA_TR_DIR = path.join(SHERPA_CACHE_DIR, "tr");
export const SHERPA_TTS_DIR = path.join(SHERPA_CACHE_DIR, "tts");
export const WHISPER_CACHE_DIR = path.join(CACHE_DIR, "whisper");
export const NLLB_CACHE_DIR = path.join(CACHE_DIR, "nllb");
export const WEB_DIST_DIR = path.join(MONOREPO_ROOT, "apps", "web", "dist");
export const RUNTIME_NODE_DIR = path.join(MONOREPO_ROOT, "runtime", "node");
export const API_SCRIPTS_DIR = path.join(MONOREPO_ROOT, "services", "api", "scripts");
