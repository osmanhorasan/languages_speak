import { create } from "zustand";
import type { PipelineStage } from "@/lib/audio/speechPipeline";
import type { SpeechQualityPreset } from "@/lib/audio/speechQuality";
import type {
  EngineMode,
  IncomingCaptureMode,
  LanguageCode,
  TtsVoiceGender,
} from "@/lib/constants";
import { STORAGE_KEYS } from "@/lib/constants";

export type PipelineStatus = "idle" | "starting" | "running" | "error" | "paused";
export type SubtitleDirection = "incoming" | "outgoing";

export interface SubtitleLine {
  id: string;
  source: string;
  translated: string;
  direction: SubtitleDirection;
  timestamp: number;
}

export interface PipelineActivity {
  stage: PipelineStage | "idle";
  detail: string | null;
  queueDepth: number;
  processing: boolean;
  statusMessage: string | null;
  timing?: { sttMs: number; translateMs: number; ttsMs: number } | null;
}

const idlePipelineActivity = (): PipelineActivity => ({
  stage: "idle",
  detail: null,
  queueDepth: 0,
  processing: false,
  statusMessage: null,
});

interface AppState {
  engine: EngineMode;
  incomingLang: LanguageCode;
  outgoingLang: LanguageCode;
  ttsVoiceGender: TtsVoiceGender;
  outgoingVoiceGender: TtsVoiceGender;
  incomingVoiceGender: TtsVoiceGender;
  speechQuality: SpeechQualityPreset;
  pushToTalk: boolean;
  isSpeaking: boolean;
  setupComplete: boolean;
  wizardStep: number;

  sessionActive: boolean;
  sessionStartedAt: number | null;
  sessionSeconds: number;

  incomingStatus: PipelineStatus;
  outgoingStatus: PipelineStatus;
  incomingError: string | null;
  outgoingError: string | null;

  subtitles: SubtitleLine[];
  currentSource: string;
  currentTranslated: string;
  currentDirection: SubtitleDirection | null;

  incomingActivity: PipelineActivity;
  outgoingActivity: PipelineActivity;

  headphoneDeviceId: string;
  virtualMicDeviceId: string;
  microphoneDeviceId: string;
  loopbackDeviceId: string;
  incomingCaptureMode: IncomingCaptureMode;
  audioDevices: MediaDeviceInfo[];
  inputDevices: MediaDeviceInfo[];

  micInputLevel: number;
  incomingInputLevel: number;

  subtitleDrawerOpen: boolean;

  setEngine: (engine: EngineMode) => void;
  setIncomingLang: (lang: LanguageCode) => void;
  setOutgoingLang: (lang: LanguageCode) => void;
  setTtsVoiceGender: (gender: TtsVoiceGender) => void;
  setOutgoingVoiceGender: (gender: TtsVoiceGender) => void;
  setIncomingVoiceGender: (gender: TtsVoiceGender) => void;
  setSpeechQuality: (preset: SpeechQualityPreset) => void;
  setPushToTalk: (v: boolean) => void;
  setIsSpeaking: (v: boolean) => void;
  setSetupComplete: (v: boolean) => void;
  setWizardStep: (step: number) => void;
  setSessionActive: (v: boolean) => void;
  tickSession: () => void;
  setIncomingStatus: (s: PipelineStatus, error?: string | null) => void;
  setOutgoingStatus: (s: PipelineStatus, error?: string | null) => void;
  addSubtitle: (source: string, translated: string, direction: SubtitleDirection) => void;
  clearSubtitles: () => void;
  setIncomingActivity: (patch: Partial<PipelineActivity>) => void;
  setOutgoingActivity: (patch: Partial<PipelineActivity>) => void;
  resetPipelineActivity: () => void;
  setHeadphoneDeviceId: (id: string) => void;
  setVirtualMicDeviceId: (id: string) => void;
  setMicrophoneDeviceId: (id: string) => void;
  setLoopbackDeviceId: (id: string) => void;
  setIncomingCaptureMode: (mode: IncomingCaptureMode) => void;
  setAudioDevices: (devices: MediaDeviceInfo[]) => void;
  setInputDevices: (devices: MediaDeviceInfo[]) => void;
  setMicInputLevel: (level: number) => void;
  setIncomingInputLevel: (level: number) => void;
  setPartialSubtitle: (direction: SubtitleDirection, source: string, translated?: string) => void;
  setSubtitleDrawerOpen: (open: boolean) => void;
}

function loadLang(key: string, fallback: LanguageCode): LanguageCode {
  const v = localStorage.getItem(key);
  return (v as LanguageCode) ?? fallback;
}

function loadTtsVoiceGender(): TtsVoiceGender {
  const v = localStorage.getItem(STORAGE_KEYS.ttsVoiceGender);
  return v === "male" ? "male" : "female";
}

function loadGender(key: string, fallback: TtsVoiceGender): TtsVoiceGender {
  const v = localStorage.getItem(key);
  if (v === "male" || v === "female") return v;
  return fallback;
}

function loadSpeechQuality(): SpeechQualityPreset {
  const v = localStorage.getItem(STORAGE_KEYS.speechQuality);
  if (v === "fast" || v === "accurate" || v === "balanced") return v;
  return "balanced";
}

function loadPushToTalk(): boolean {
  const v = localStorage.getItem(STORAGE_KEYS.pushToTalk);
  return v === null ? true : v === "true";
}

export const useAppStore = create<AppState>((set, get) => ({
  engine: (localStorage.getItem(STORAGE_KEYS.engine) as EngineMode) ?? "free",
  incomingLang: loadLang(STORAGE_KEYS.incomingLang, "tr"),
  outgoingLang: loadLang(STORAGE_KEYS.outgoingLang, "en"),
  ttsVoiceGender: loadTtsVoiceGender(),
  outgoingVoiceGender: loadGender(STORAGE_KEYS.outgoingVoiceGender, "male"),
  incomingVoiceGender: loadGender(STORAGE_KEYS.incomingVoiceGender, "female"),
  speechQuality: loadSpeechQuality(),
  pushToTalk: loadPushToTalk(),
  isSpeaking: false,
  setupComplete: localStorage.getItem(STORAGE_KEYS.setupComplete) === "true",
  wizardStep: 0,

  sessionActive: false,
  sessionStartedAt: null,
  sessionSeconds: 0,

  incomingStatus: "idle",
  outgoingStatus: "idle",
  incomingError: null,
  outgoingError: null,

  subtitles: [],
  currentSource: "",
  currentTranslated: "",
  currentDirection: null,

  incomingActivity: idlePipelineActivity(),
  outgoingActivity: idlePipelineActivity(),

  headphoneDeviceId: localStorage.getItem(STORAGE_KEYS.headphoneDevice) ?? "",
  virtualMicDeviceId: localStorage.getItem(STORAGE_KEYS.virtualMicDevice) ?? "",
  microphoneDeviceId: localStorage.getItem(STORAGE_KEYS.microphoneDevice) ?? "",
  loopbackDeviceId: localStorage.getItem(STORAGE_KEYS.loopbackDevice) ?? "",
  incomingCaptureMode:
    (localStorage.getItem(STORAGE_KEYS.incomingCaptureMode) as IncomingCaptureMode) ?? "cable",
  audioDevices: [],
  inputDevices: [],
  micInputLevel: 0,
  incomingInputLevel: 0,
  subtitleDrawerOpen: false,

  setEngine: (engine) => {
    localStorage.setItem(STORAGE_KEYS.engine, engine);
    set({ engine });
  },
  setIncomingLang: (lang) => {
    localStorage.setItem(STORAGE_KEYS.incomingLang, lang);
    set({ incomingLang: lang });
  },
  setOutgoingLang: (lang) => {
    localStorage.setItem(STORAGE_KEYS.outgoingLang, lang);
    set({ outgoingLang: lang });
  },
  setTtsVoiceGender: (gender) => {
    localStorage.setItem(STORAGE_KEYS.ttsVoiceGender, gender);
    set({ ttsVoiceGender: gender });
  },
  setOutgoingVoiceGender: (gender) => {
    localStorage.setItem(STORAGE_KEYS.outgoingVoiceGender, gender);
    set({ outgoingVoiceGender: gender });
  },
  setIncomingVoiceGender: (gender) => {
    localStorage.setItem(STORAGE_KEYS.incomingVoiceGender, gender);
    set({ incomingVoiceGender: gender });
  },
  setSpeechQuality: (speechQuality) => {
    localStorage.setItem(STORAGE_KEYS.speechQuality, speechQuality);
    set({ speechQuality });
  },
  setPushToTalk: (v) => {
    localStorage.setItem(STORAGE_KEYS.pushToTalk, String(v));
    set({ pushToTalk: v });
  },
  setIsSpeaking: (v) => set({ isSpeaking: v }),
  setSetupComplete: (v) => {
    localStorage.setItem(STORAGE_KEYS.setupComplete, String(v));
    set({ setupComplete: v });
  },
  setWizardStep: (step) => set({ wizardStep: step }),
  setSessionActive: (v) =>
    set({
      sessionActive: v,
      sessionStartedAt: v ? Date.now() : null,
      sessionSeconds: v ? get().sessionSeconds : 0,
    }),
  tickSession: () => {
    const { sessionStartedAt, sessionActive } = get();
    if (!sessionActive || !sessionStartedAt) return;
    set({ sessionSeconds: Math.floor((Date.now() - sessionStartedAt) / 1000) });
  },
  setIncomingStatus: (incomingStatus, error = null) =>
    set({ incomingStatus, incomingError: error }),
  setOutgoingStatus: (outgoingStatus, error = null) =>
    set({ outgoingStatus, outgoingError: error }),
  addSubtitle: (source, translated, direction) =>
    set((s) => ({
      subtitles: [
        ...s.subtitles.slice(-19),
        { id: crypto.randomUUID(), source, translated, direction, timestamp: Date.now() },
      ],
      currentSource: source,
      currentTranslated: translated,
      currentDirection: direction,
      subtitleDrawerOpen: true,
    })),
  clearSubtitles: () =>
    set({
      subtitles: [],
      currentSource: "",
      currentTranslated: "",
      currentDirection: null,
    }),
  setIncomingActivity: (patch) =>
    set((s) => ({ incomingActivity: { ...s.incomingActivity, ...patch } })),
  setOutgoingActivity: (patch) =>
    set((s) => ({ outgoingActivity: { ...s.outgoingActivity, ...patch } })),
  resetPipelineActivity: () =>
    set({
      incomingActivity: idlePipelineActivity(),
      outgoingActivity: idlePipelineActivity(),
    }),
  setHeadphoneDeviceId: (id) => {
    localStorage.setItem(STORAGE_KEYS.headphoneDevice, id);
    set({ headphoneDeviceId: id });
  },
  setVirtualMicDeviceId: (id) => {
    localStorage.setItem(STORAGE_KEYS.virtualMicDevice, id);
    set({ virtualMicDeviceId: id });
  },
  setMicrophoneDeviceId: (id) => {
    localStorage.setItem(STORAGE_KEYS.microphoneDevice, id);
    set({ microphoneDeviceId: id });
  },
  setLoopbackDeviceId: (id) => {
    localStorage.setItem(STORAGE_KEYS.loopbackDevice, id);
    set({ loopbackDeviceId: id });
  },
  setIncomingCaptureMode: (mode) => {
    localStorage.setItem(STORAGE_KEYS.incomingCaptureMode, mode);
    set({ incomingCaptureMode: mode });
  },
  setAudioDevices: (audioDevices) => set({ audioDevices }),
  setInputDevices: (inputDevices) => set({ inputDevices }),
  setMicInputLevel: (micInputLevel) => set({ micInputLevel }),
  setIncomingInputLevel: (incomingInputLevel) => set({ incomingInputLevel }),
  setPartialSubtitle: (direction, source, translated = "") =>
    set({
      currentSource: source,
      currentTranslated: translated,
      currentDirection: direction,
      subtitleDrawerOpen: true,
    }),
  setSubtitleDrawerOpen: (subtitleDrawerOpen) => set({ subtitleDrawerOpen }),
}));
