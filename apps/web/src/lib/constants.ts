export type {
  EngineMode,
  IncomingCaptureMode,
  TtsVoiceGender,
  LanguageCode,
  SpeechQualityPreset,
  SherpaLangKey,
} from "@languages-speak/shared";

export {
  LANGUAGES,
  SPEECH_LANG,
  OPENAI_OUTPUT_LANGUAGES,
  inferSpokenLanguage,
  inferRemoteLanguage,
  resolveSessionLanguages,
  languageLabel,
} from "@languages-speak/shared";

export const TTS_VOICE_OPTIONS = [
  { value: "female" as const, label: "Kadın sesi" },
  { value: "male" as const, label: "Erkek sesi" },
] as const;

export const COST_PER_HOUR_USD = 4;

export const STORAGE_KEYS = {
  incomingLang: "ls_incoming_lang",
  outgoingLang: "ls_outgoing_lang",
  headphoneDevice: "ls_headphone_device",
  virtualMicDevice: "ls_virtual_mic_device",
  microphoneDevice: "ls_microphone_device",
  setupComplete: "ls_setup_complete",
  pushToTalk: "ls_push_to_talk",
  engine: "ls_engine",
  incomingCaptureMode: "ls_incoming_capture_mode",
  loopbackDevice: "ls_loopback_device",
  ttsVoiceGender: "ls_tts_voice_gender",
  outgoingVoiceGender: "ls_outgoing_voice_gender",
  incomingVoiceGender: "ls_incoming_voice_gender",
  speechQuality: "ls_speech_quality",
} as const;

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function estimateCostUsd(seconds: number): string {
  return ((seconds / 3600) * COST_PER_HOUR_USD).toFixed(3);
}
