import { captureMicrophone } from "../realtimeTranslation";
import {
  startPttPcmCapture,
  startVadCapture,
  type PttPcmCaptureHandle,
  type VadCaptureHandle,
} from "../audio/vadCapture";
import { getSpeechQualityConfig } from "../audio/speechQuality";
import { StreamingSpeechHandler } from "../stt/streamingSpeechPipeline";
import type { PipelineStage } from "../audio/speechPipeline";
import { preloadModels } from "./localApi";
import type { TtsVoiceGender } from "../constants";

export interface FreeOutgoingPipelineOptions {
  sourceLanguage: string;
  targetLanguage: string;
  modelsReady?: Promise<void>;
  voiceGender?: TtsVoiceGender;
  virtualMicDeviceId?: string;
  microphoneDeviceId?: string;
  /** true = bas-konuş (Space); false = sürekli otomatik algılama (VAD). */
  pushToTalk?: boolean;
  onSubtitle?: (source: string, translated: string) => void;
  onPartialSubtitle?: (source: string, translated?: string) => void;
  onStatus?: (status: string) => void;
  onError?: (error: string) => void;
  onMicLevel?: (rms: number) => void;
  onStage?: (stage: PipelineStage, detail?: string) => void;
  onQueueDepth?: (depth: number, processing: boolean) => void;
  onTiming?: (timing: { sttMs: number; translateMs: number; ttsMs: number }) => void;
  shouldPauseMic?: () => boolean;
  speechQuality?: import("../audio/speechQuality").SpeechQualityPreset;
}

export class FreeOutgoingPipeline {
  private stream: MediaStream | null = null;
  private pttCapture: PttPcmCaptureHandle | null = null;
  private vadCapture: VadCaptureHandle | null = null;
  private handler: StreamingSpeechHandler | null = null;
  private modelsReady: Promise<void> | null = null;
  private stopped = false;
  private lastText = "";
  private lastTextAt = 0;

  constructor(private options: FreeOutgoingPipelineOptions) {}

  async start(): Promise<void> {
    this.stopped = false;

    this.options.onStatus?.("Mikrofon aciliyor…");
    this.stream = await captureMicrophone(this.options.microphoneDeviceId);

    this.modelsReady =
      this.options.modelsReady ??
      preloadModels(this.options.sourceLanguage, this.options.targetLanguage);

    const pushToTalk = this.options.pushToTalk ?? true;

    this.handler = new StreamingSpeechHandler({
      sourceLang: this.options.sourceLanguage,
      targetLang: this.options.targetLanguage,
      direction: "outgoing",
      outputDeviceId: this.options.virtualMicDeviceId,
      voiceGender: this.options.voiceGender,
      lastText: this.lastText,
      lastTextAtMs: this.lastTextAt,
      speechQuality: this.options.speechQuality ?? "balanced",
      speechInputMode: "segment",
      livePartials: true,
      subtitleBeforeTts: true,
      onPartialSubtitle: this.options.onPartialSubtitle,
      onSubtitle: (source, translated) => {
        this.lastText = source;
        this.lastTextAt = Date.now();
        this.options.onSubtitle?.(source, translated);
      },
      onStage: (stage, detail) => this.options.onStage?.(stage, detail),
      onTiming: this.options.onTiming,
      onError: (message) => this.options.onError?.(message),
      onQueueState: (depth, processing) => this.options.onQueueDepth?.(depth, processing),
    });

    const warmup = this.modelsReady.then(() => this.handler!.prepare());

    const onLevel = this.options.onMicLevel;
    const onUtterance = (samples: Float32Array, durationSec?: number) => {
      const sec = durationSec ?? samples.length / 16000;
      void this.handler?.onUtterance(samples, sec);
    };

    if (pushToTalk) {
      this.pttCapture = startPttPcmCapture(this.stream, {
        onUtterance,
        onLevel,
        onSpeechStart: () => this.handler?.onSpeechStart(),
        onPcmFrame: (frame) => this.handler?.onPcmFrame(frame),
      });
      this.options.onStatus?.("Giden hat aktif — Space veya butona basılı tutun");
    } else {
      const quality = getSpeechQualityConfig(this.options.speechQuality ?? "balanced");
      // Kalibrasyon yok (ayrı AudioContext mikrofon track'ini bozabiliyor) —
      // PTT ile aynı stream akışı, hassas sabit eşikli VAD + içsel gürültü tabanı uyarlaması.
      // Cümle ortasında kesmesin: yalnızca gerçek sessizlikte (mutlak eşik altı) bitir,
      // ve kelime/cümle araları için uzun sessizlik toleransı tanı.
      const silenceMs = Math.max(quality.outgoingSilenceMs, 900);
      this.vadCapture = startVadCapture(this.stream, {
        // Sürekli modda mikrofonu DURAKLATMA: giden TTS sanal mikrofona (CABLE) gider,
        // fiziksel mikrofona değil — duraklatmak konuşmanın devamını kaçırır.
        isPaused: () => false,
        speechThreshold: 0.012,
        adaptiveNoiseFloor: true,
        silenceMs,
        minSpeechMs: quality.outgoingMinSpeechMs,
        maxSpeechMs: 15000,
        refractoryMs: 200,
        startFramesRequired: 2,
        endOnRelativeDip: false,
        onSpeechStart: () => this.handler?.onSpeechStart(),
        onPcmFrame: (frame) => this.handler?.onPcmFrame(frame),
        onUtterance,
        onLevel,
      });
      this.options.onStatus?.(
        `Giden hat aktif — sürekli algılama (${(silenceMs / 1000).toFixed(1)} sn duraklama toleransı)`
      );
    }

    try {
      await warmup;
    } catch (e) {
      this.options.onError?.(String(e));
      throw e;
    }
  }

  setSpeaking(speaking: boolean) {
    if (this.stopped || !this.pttCapture) return;
    if (speaking) {
      this.pttCapture.startUtterance();
    } else {
      this.pttCapture.stopUtterance();
    }
  }

  stop() {
    this.stopped = true;
    this.handler?.stop();
    this.pttCapture?.stop();
    this.vadCapture?.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.handler = null;
    this.pttCapture = null;
    this.vadCapture = null;
    this.stream = null;
    this.modelsReady = null;
  }
}
