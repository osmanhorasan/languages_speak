import fs from "fs";
import path from "path";
import { TTS_VOICES, type TtsVoiceId, type TtsVoiceGender } from "@languages-speak/shared";
import { SHERPA_TTS_DIR } from "./paths.js";

export interface TtsModelPaths {
  voiceId: TtsVoiceId;
  engine: "vits-piper" | "vits-mms";
  model: string;
  tokens: string;
  /** Piper için espeak-ng-data klasörü; MMS'te yok. */
  dataDir?: string;
  modelDir: string;
}

function walk(dir: string): { files: string[]; dirs: string[] } {
  const files: string[] = [];
  const dirs: string[] = [];
  if (!fs.existsSync(dir)) return { files, dirs };
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        dirs.push(full);
        stack.push(full);
      } else {
        files.push(full);
      }
    }
  }
  return { files, dirs };
}

export function resolveTtsModel(voiceId: TtsVoiceId): TtsModelPaths | null {
  const root = path.join(SHERPA_TTS_DIR, voiceId);
  const { files, dirs } = walk(root);
  if (files.length === 0) return null;

  const tokens = files.find((f) => path.basename(f) === "tokens.txt");
  // espeak-ng-data dışındaki .onnx (vocab/espeak değil) — asıl model.
  const model = files.find(
    (f) => f.endsWith(".onnx") && !f.includes(`${path.sep}espeak-ng-data${path.sep}`)
  );
  if (!tokens || !model) return null;

  const spec = TTS_VOICES[voiceId];
  const dataDir = dirs.find((d) => path.basename(d) === "espeak-ng-data");

  return {
    voiceId,
    engine: spec.engine,
    model,
    tokens,
    dataDir: spec.engine === "vits-piper" ? dataDir : undefined,
    modelDir: path.dirname(model),
  };
}

export function isTtsVoiceReady(voiceId: TtsVoiceId): boolean {
  return resolveTtsModel(voiceId) !== null;
}

export function resolveTtsVoiceFor(
  lang: string,
  gender: TtsVoiceGender
): TtsModelPaths | null {
  const want = `${lang}-${gender}` as TtsVoiceId;
  if (want in TTS_VOICES) {
    const exact = resolveTtsModel(want);
    if (exact) return exact;
  }
  // İstenen cinsiyet kurulu değilse aynı dilde diğer cinsiyete düş.
  const other = `${lang}-${gender === "female" ? "male" : "female"}` as TtsVoiceId;
  if (other in TTS_VOICES) {
    const fallback = resolveTtsModel(other);
    if (fallback) return fallback;
  }
  return null;
}

export function listTtsVoices() {
  return (Object.keys(TTS_VOICES) as TtsVoiceId[]).map((id) => ({
    ...TTS_VOICES[id],
    installed: isTtsVoiceReady(id),
  }));
}
