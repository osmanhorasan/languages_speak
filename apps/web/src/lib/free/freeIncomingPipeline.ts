import { captureIncomingAudio } from "../realtimeTranslation";
import { startVadCapture, type VadCaptureHandle } from "../audio/vadCapture";
import { StreamingSpeechHandler } from "../stt/streamingSpeechPipeline";
import type { PipelineStage } from "../audio/speechPipeline";
import { getSpeechQualityConfig, type SpeechQualityPreset } from "../audio/speechQuality";
import { preloadModels } from "./localApi";
import type { IncomingCaptureMode, TtsVoiceGender } from "../constants";

export interface FreeIncomingPipelineOptions {
  targetLanguage: string;
  sourceLanguage?: string;
  modelsReady?: Promise<void>;
  voiceGender?: TtsVoiceGender;
  headphoneDeviceId?: string;
  incomingCaptureMode?: IncomingCaptureMode;
  loopbackDeviceId?: string;
  onSubtitle: (source: string, translated: string) => void;
  onPartialSubtitle?: (source: string, translated?: string) => void;
  onStatus?: (status: string) => void;
  onError?: (error: string) => void;
  onInputLevel?: (rms: number) => void;
  onStage?: (stage: PipelineStage, detail?: string) => void;
  onQueueDepth?: (depth: number, processing: boolean) => void;
  onTiming?: (timing: { sttMs: number; translateMs: number; ttsMs: number }) => void;
  shouldPauseIncoming?: () => boolean;
  speechQuality?: SpeechQualityPreset;
}

export class FreeIncomingPipeline {
  private stream: MediaStream | null = null;
  private capture: VadCaptureHandle | null = null;
  private handler: StreamingSpeechHandler | null = null;
  private modelsReady: Promise<void> | null = null;
  private lastText = "";
  private lastTextAt = 0;

  constructor(private options: FreeIncomingPipelineOptions) {}

  async start(): Promise<void> {
    const sourceLang = this.options.sourceLanguage ?? "en";
    const targetLang = this.options.targetLanguage;
    const quality = getSpeechQualityConfig(this.options.speechQuality ?? "balanced");

    this.options.onStatus?.("Gelen ses cihazi aciliyor…");
    this.stream = await captureIncomingAudio(
      this.options.incomingCaptureMode ?? "cable",
      this.options.loopbackDeviceId
    );

    this.modelsReady =
      this.options.modelsReady ?? preloadModels(sourceLang, targetLang);

    this.handler = new StreamingSpeechHandler({
      sourceLang,
      targetLang,
      direction: "incoming",
      outputDeviceId: this.options.headphoneDeviceId,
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
        this.options.onSubtitle(source, translated);
      },
      onStage: (stage, detail) => this.options.onStage?.(stage, detail),
      onTiming: this.options.onTiming,
      onError: (message) => this.options.onError?.(message),
      onQueueState: (depth, processing) => this.options.onQueueDepth?.(depth, processing),
    });

    // Giden modla aynı doğal algılama: gerçek VAD + uyarlanabilir gürültü tabanı.
    // CABLE seviyesi mikrofondan düşük olabilir → daha hassas taban eşik.
    // Yalnızca gerçek sessizlikte bitir (cümle ortasında bölme), karşı taraf
    // duraklayınca çevir.
    const silenceMs = Math.max(quality.incomingSilenceMs, 700);
    this.capture = startVadCapture(this.stream, {
      // Kendi çevirimizin CABLE Input→Output geri beslemesini engelle (giden TTS çalarken duraklat).
      isPaused: () => this.options.shouldPauseIncoming?.() ?? false,
      speechThreshold: 0.0022,
      adaptiveNoiseFloor: true,
      noiseFloorMultiplier: 1.8,
      silenceMs,
      minSpeechMs: Math.max(quality.incomingMinSpeechMs, 150),
      maxSpeechMs: 15000,
      refractoryMs: 150,
      startFramesRequired: 1,
      endOnRelativeDip: false,
      onSpeechStart: () => this.handler?.onSpeechStart(),
      onPcmFrame: (frame) => this.handler?.onPcmFrame(frame),
      onUtterance: (samples, durationSec) => {
        void this.handler?.onUtterance(samples, durationSec);
      },
      onLevel: this.options.onInputLevel,
    });

    try {
      await this.modelsReady;
      await this.handler.prepare();
    } catch (e) {
      this.options.onError?.(String(e));
      throw e;
    }

    this.options.onStatus?.(
      `Gelen hat aktif — ${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()} (sürekli algılama)`
    );
  }

  setPaused(_paused: boolean) {}

  stop() {
    this.handler?.stop();
    this.capture?.stop();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.handler = null;
    this.capture = null;
    this.stream = null;
    this.modelsReady = null;
  }
}
