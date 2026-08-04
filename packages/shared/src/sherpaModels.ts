import type { SherpaLangKey } from "./types.js";

export const SHERPA_MODELS: Record<
  SherpaLangKey,
  { label: string; hint: string; sizeMb: number }
> = {
  en: {
    label: "Zipformer EN (2023-06-26)",
    hint: "İngilizce streaming · yüksek doğruluk · ~330 MB",
    sizeMb: 330,
  },
  tr: {
    label: "Kroko TR 64l",
    hint: "Türkçe streaming · ~147 MB",
    sizeMb: 147,
  },
};
