import { SPEECH_LANG, type LanguageCode, type TtsVoiceGender } from "./constants";
import type { InstalledTtsVoice } from "./free/freeApi";

function culturePrefix(culture: string) {
  return culture.split("-")[0].toLowerCase();
}

function matchesLanguage(voiceCulture: string, language: LanguageCode) {
  const target = (SPEECH_LANG[language] ?? "en-US").toLowerCase();
  const voice = voiceCulture.toLowerCase();
  return voice === target || voice.startsWith(`${culturePrefix(target)}-`);
}

export function countVoicesByGender(voices: InstalledTtsVoice[]) {
  const enabled = voices.filter((voice) => voice.enabled !== false);
  return {
    female: enabled.filter((voice) => voice.gender === "Female").length,
    male: enabled.filter((voice) => voice.gender === "Male").length,
    total: enabled.length,
  };
}

export function isTtsGenderAvailable(
  voices: InstalledTtsVoice[],
  language: LanguageCode,
  gender: TtsVoiceGender
): boolean {
  const targetGender = gender === "male" ? "Male" : "Female";
  const enabled = voices.filter((voice) => voice.enabled !== false);
  if (enabled.some((voice) => voice.gender === targetGender && matchesLanguage(voice.culture, language))) {
    return true;
  }
  return enabled.some((voice) => voice.gender === targetGender);
}

export function describeInstalledTtsVoices(voices: InstalledTtsVoice[]): string {
  const enabled = voices.filter((voice) => voice.enabled !== false);
  if (enabled.length === 0) return "Hic TTS sesi bulunamadi.";
  return enabled
    .map((voice) => `${voice.name} (${voice.culture}, ${voice.gender === "Female" ? "Kadin" : voice.gender === "Male" ? "Erkek" : voice.gender})`)
    .join("; ");
}
