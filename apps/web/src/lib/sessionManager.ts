import type { EngineMode, LanguageCode, TtsVoiceGender } from "./constants";
import { resolveSessionLanguages } from "./constants";
import type { SpeechQualityPreset } from "./audio/speechQuality";
import type { PipelineStage } from "./audio/speechPipeline";
import { IncomingPipeline } from "./incomingPipeline";
import { OutgoingPipeline } from "./outgoingPipeline";
import { FreeIncomingPipeline } from "./free/freeIncomingPipeline";
import { FreeOutgoingPipeline } from "./free/freeOutgoingPipeline";
import { preloadModels } from "./free/localApi";

export interface SessionConfig {
  engine: EngineMode;
  incomingLanguage: LanguageCode;
  outgoingLanguage: LanguageCode;
  ttsVoiceGender?: TtsVoiceGender;
  outgoingVoiceGender?: TtsVoiceGender;
  incomingVoiceGender?: TtsVoiceGender;
  speechQuality?: SpeechQualityPreset;
  headphoneDeviceId?: string;
  virtualMicDeviceId?: string;
  microphoneDeviceId?: string;
  incomingCaptureMode?: import("./constants").IncomingCaptureMode;
  loopbackDeviceId?: string;
  pushToTalk: boolean;
  onIncomingSubtitle: (source: string, translated: string) => void;
  onOutgoingSubtitle?: (source: string, translated: string) => void;
  onIncomingStatus: (status: string) => void;
  onOutgoingStatus: (status: string) => void;
  onIncomingError: (error: string) => void;
  onOutgoingError: (error: string) => void;
  onIncomingStage?: (stage: PipelineStage, detail?: string) => void;
  onOutgoingStage?: (stage: PipelineStage, detail?: string) => void;
  onIncomingQueueDepth?: (depth: number, processing: boolean) => void;
  onOutgoingQueueDepth?: (depth: number, processing: boolean) => void;
  isSpeaking: () => boolean;
  shouldPauseIncoming?: () => boolean;
  shouldPauseOutgoingMic?: () => boolean;
  onMicLevel?: (rms: number) => void;
  onIncomingPartialSubtitle?: (source: string, translated?: string) => void;
  onOutgoingPartialSubtitle?: (source: string, translated?: string) => void;
  onIncomingTiming?: (timing: { sttMs: number; translateMs: number; ttsMs: number }) => void;
  onOutgoingTiming?: (timing: { sttMs: number; translateMs: number; ttsMs: number }) => void;
  onIncomingLevel?: (rms: number) => void;
}

type Pipeline = {
  start: () => Promise<void>;
  stop: () => void;
  setPaused?: (paused: boolean) => void;
  setSpeaking?: (speaking: boolean) => void;
};

export class SessionManager {
  private incoming: Pipeline | null = null;
  private outgoing: Pipeline | null = null;
  private pushToTalk: boolean;
  private isSpeakingFn: () => boolean;

  constructor(private config: SessionConfig) {
    this.pushToTalk = config.pushToTalk;
    this.isSpeakingFn = config.isSpeaking;
  }

  async start(): Promise<void> {
    if (this.config.engine === "free") {
      const langs = resolveSessionLanguages(
        this.config.incomingLanguage,
        this.config.outgoingLanguage
      );

      const incomingModelsReady = preloadModels(
        langs.remoteSpeakLanguage,
        langs.hearLanguage
      );
      const outgoingModelsReady = preloadModels(
        langs.userSpeakLanguage,
        langs.sendLanguage
      );

      this.incoming = new FreeIncomingPipeline({
        targetLanguage: langs.hearLanguage,
        sourceLanguage: langs.remoteSpeakLanguage,
        modelsReady: incomingModelsReady,
        headphoneDeviceId: this.config.headphoneDeviceId,
        incomingCaptureMode: this.config.incomingCaptureMode,
        loopbackDeviceId: this.config.loopbackDeviceId,
        voiceGender: this.config.incomingVoiceGender ?? this.config.ttsVoiceGender,
        onSubtitle: this.config.onIncomingSubtitle,
        onPartialSubtitle: this.config.onIncomingPartialSubtitle,
        onTiming: this.config.onIncomingTiming,
        onStatus: this.config.onIncomingStatus,
        onError: this.config.onIncomingError,
        onInputLevel: this.config.onIncomingLevel,
        onStage: this.config.onIncomingStage,
        onQueueDepth: this.config.onIncomingQueueDepth,
        shouldPauseIncoming:
          this.config.shouldPauseIncoming ??
          (() => this.pushToTalk && this.isSpeakingFn()),
        speechQuality: this.config.speechQuality,
      });

      this.outgoing = new FreeOutgoingPipeline({
        sourceLanguage: langs.userSpeakLanguage,
        targetLanguage: langs.sendLanguage,
        modelsReady: outgoingModelsReady,
        virtualMicDeviceId: this.config.virtualMicDeviceId,
        microphoneDeviceId: this.config.microphoneDeviceId,
        voiceGender: this.config.outgoingVoiceGender ?? this.config.ttsVoiceGender,
        speechQuality: this.config.speechQuality,
        pushToTalk: this.config.pushToTalk,
        onSubtitle: this.config.onOutgoingSubtitle,
        onPartialSubtitle: this.config.onOutgoingPartialSubtitle,
        onTiming: this.config.onOutgoingTiming,
        onStatus: this.config.onOutgoingStatus,
        onError: this.config.onOutgoingError,
        onMicLevel: this.config.onMicLevel,
        onStage: this.config.onOutgoingStage,
        onQueueDepth: this.config.onOutgoingQueueDepth,
        shouldPauseMic: this.config.shouldPauseOutgoingMic,
      });
    } else {
      this.incoming = new IncomingPipeline({
        targetLanguage: this.config.incomingLanguage,
        headphoneDeviceId: this.config.headphoneDeviceId,
        incomingCaptureMode: this.config.incomingCaptureMode,
        loopbackDeviceId: this.config.loopbackDeviceId,
        onSubtitle: this.config.onIncomingSubtitle,
        onStatus: this.config.onIncomingStatus,
        onError: this.config.onIncomingError,
        shouldPauseIncoming:
          this.config.shouldPauseIncoming ??
          (() => this.pushToTalk && this.isSpeakingFn()),
      });

      this.outgoing = new OutgoingPipeline({
        targetLanguage: this.config.outgoingLanguage,
        virtualMicDeviceId: this.config.virtualMicDeviceId,
        onSubtitle: this.config.onOutgoingSubtitle,
        onStatus: this.config.onOutgoingStatus,
        onError: this.config.onOutgoingError,
        isEnabled: () => !this.pushToTalk || this.isSpeakingFn(),
      });
    }

    await Promise.all([this.incoming.start(), this.outgoing.start()]);
  }

  updatePushToTalk(speaking: boolean) {
    this.incoming?.setPaused?.(speaking);
    this.outgoing?.setSpeaking?.(speaking);
  }

  stop() {
    this.incoming?.stop();
    this.outgoing?.stop();
    this.incoming = null;
    this.outgoing = null;
  }
}
