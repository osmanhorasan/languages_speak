export const LANGUAGES = [
  { code: "tr", label: "Türkçe", flag: "🇹🇷" },
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "de", label: "Deutsch", flag: "🇩🇪" },
  { code: "es", label: "Español", flag: "🇪🇸" },
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "it", label: "Italiano", flag: "🇮🇹" },
  { code: "ru", label: "Русский", flag: "🇷🇺" },
  { code: "ja", label: "日本語", flag: "🇯🇵" },
  { code: "zh", label: "中文", flag: "🇨🇳" },
  { code: "ko", label: "한국어", flag: "🇰🇷" },
  { code: "ar", label: "العربية", flag: "🇸🇦" },
  { code: "pt", label: "Português", flag: "🇵🇹" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const SPEECH_LANG: Record<string, string> = {
  tr: "tr-TR",
  en: "en-US",
  de: "de-DE",
  es: "es-ES",
  fr: "fr-FR",
  it: "it-IT",
  ru: "ru-RU",
  ja: "ja-JP",
  zh: "zh-CN",
  ko: "ko-KR",
  ar: "ar-SA",
  pt: "pt-BR",
};

export const OPENAI_OUTPUT_LANGUAGES = new Set([
  "es", "pt", "fr", "ja", "ru", "zh", "de", "ko", "hi", "id", "vi", "it", "en",
]);

export function inferSpokenLanguage(incoming: string, outgoing: string): string {
  if (incoming === "tr" && outgoing === "en") return "tr";
  if (incoming === "en" && outgoing === "tr") return "en";
  return incoming;
}

export function inferRemoteLanguage(incoming: string, outgoing: string): string {
  if (incoming === "tr" && outgoing === "en") return "en";
  if (incoming === "en" && outgoing === "tr") return "tr";
  return outgoing;
}

export function resolveSessionLanguages(incoming: LanguageCode, outgoing: LanguageCode) {
  return {
    hearLanguage: incoming,
    sendLanguage: outgoing,
    remoteSpeakLanguage: inferRemoteLanguage(incoming, outgoing) as LanguageCode,
    userSpeakLanguage: inferSpokenLanguage(incoming, outgoing) as LanguageCode,
  };
}

export function languageLabel(code: string): string {
  return LANGUAGES.find((l) => l.code === code)?.label ?? code.toUpperCase();
}
