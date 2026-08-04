import type { TtsVoiceGender } from "./types.js";

/** Yerel (offline) TTS sesi kimliği: dil + cinsiyet. */
export type TtsVoiceId = "en-female" | "en-male" | "tr-female" | "tr-male";

export type TtsEngine = "vits-piper" | "vits-mms";

export interface TtsVoiceSpec {
  id: TtsVoiceId;
  lang: "en" | "tr";
  gender: TtsVoiceGender;
  engine: TtsEngine;
  label: string;
  /** Piper int8 arşivi (tar.bz2) — GitHub sherpa tts-models. */
  archive?: string;
  /** MMS doğrudan dosya indirme tabanı (HF). */
  mmsBaseUrl?: string;
  sizeMb: number;
}

export const TTS_VOICES: Record<TtsVoiceId, TtsVoiceSpec> = {
  "en-female": {
    id: "en-female",
    lang: "en",
    gender: "female",
    engine: "vits-piper",
    label: "İngilizce · Kadın (Amy)",
    archive: "vits-piper-en_US-amy-medium-int8.tar.bz2",
    sizeMb: 21,
  },
  "en-male": {
    id: "en-male",
    lang: "en",
    gender: "male",
    engine: "vits-piper",
    label: "İngilizce · Erkek (Ryan)",
    archive: "vits-piper-en_US-ryan-medium-int8.tar.bz2",
    sizeMb: 21,
  },
  "tr-female": {
    id: "tr-female",
    lang: "tr",
    gender: "female",
    engine: "vits-piper",
    label: "Türkçe · Kadın (Fettah)",
    archive: "vits-piper-tr_TR-fettah-medium-int8.tar.bz2",
    sizeMb: 21,
  },
  "tr-male": {
    id: "tr-male",
    lang: "tr",
    gender: "male",
    engine: "vits-mms",
    label: "Türkçe · Erkek (MMS)",
    mmsBaseUrl: "https://huggingface.co/willwade/mms-tts-multilingual-models-onnx/resolve/main/tur",
    sizeMb: 114,
  },
};

export function ttsVoiceId(lang: string, gender: TtsVoiceGender): TtsVoiceId | null {
  const key = `${lang}-${gender}` as TtsVoiceId;
  return key in TTS_VOICES ? key : null;
}

export const PIPER_RELEASE_BASE =
  "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models";
