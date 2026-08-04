import {
  captureIncomingAudio,
  createRealtimeTranslationSession,
  speakText,
  translateText,
  type RealtimeSessionHandle,
} from "./realtimeTranslation";
import { OPENAI_OUTPUT_LANGUAGES, type IncomingCaptureMode } from "./constants";

export interface IncomingPipelineOptions {
  targetLanguage: string;
  headphoneDeviceId?: string;
  incomingCaptureMode?: IncomingCaptureMode;
  loopbackDeviceId?: string;
  onSubtitle: (source: string, translated: string) => void;
  onStatus?: (status: string) => void;
  onError?: (error: string) => void;
  shouldPauseIncoming?: () => boolean;
}

export class IncomingPipeline {
  private handle: RealtimeSessionHandle | null = null;
  private captureStream: MediaStream | null = null;
  private sourceAccum = "";
  private translatedAccum = "";
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  constructor(private options: IncomingPipelineOptions) {}

  async start(): Promise<void> {
    this.stopped = false;
    this.options.onStatus?.("Karşı taraf sesi yakalanıyor…");

    this.captureStream = await captureIncomingAudio(
      this.options.incomingCaptureMode ?? "cable",
      this.options.loopbackDeviceId
    );
    const usesFallback = !OPENAI_OUTPUT_LANGUAGES.has(this.options.targetLanguage);

    this.options.onStatus?.("Gelen çeviri oturumu açılıyor…");

    this.handle = await createRealtimeTranslationSession({
      targetLanguage: this.options.targetLanguage,
      pipeline: "incoming",
      audioStream: this.captureStream,
      outputDeviceId: this.options.headphoneDeviceId,
      muteTranslatedAudio: usesFallback,
      onSourceDelta: (delta) => {
        if (this.options.shouldPauseIncoming?.()) return;
        this.sourceAccum += delta;
        if (usesFallback) {
          this.scheduleFallbackTranslation();
        }
      },
      onTranslatedDelta: (delta) => {
        if (this.options.shouldPauseIncoming?.()) return;
        if (!usesFallback) {
          this.translatedAccum += delta;
        }
      },
      onError: (err) => this.options.onError?.(err),
    });

    if (!usesFallback) {
      this.startTranscriptWatcher();
    }

    this.options.onStatus?.("Gelen hat aktif");
  }

  private scheduleFallbackTranslation() {
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.fallbackTimer = setTimeout(() => this.flushFallback(), 800);
  }

  private async flushFallback() {
    const source = this.sourceAccum.trim();
    if (!source || this.stopped) return;

    try {
      const translated = await translateText(source, this.options.targetLanguage);
      this.options.onSubtitle(source, translated);
      await speakText(translated, this.options.targetLanguage);
      this.sourceAccum = "";
      this.translatedAccum = "";
    } catch (e) {
      this.options.onError?.(String(e));
    }
  }

  private startTranscriptWatcher() {
    const interval = setInterval(() => {
      if (this.stopped) {
        clearInterval(interval);
        return;
      }
      if (this.options.shouldPauseIncoming?.()) return;

      const src = this.sourceAccum.trim();
      const tr = this.translatedAccum.trim();
      if (src && tr) {
        this.options.onSubtitle(src, tr);
        this.sourceAccum = "";
        this.translatedAccum = "";
      }
    }, 1500);
  }

  setPaused(paused: boolean) {
    this.handle?.setMuted(paused);
    if (paused) {
      window.speechSynthesis?.cancel();
    }
  }

  stop() {
    this.stopped = true;
    if (this.fallbackTimer) clearTimeout(this.fallbackTimer);
    this.handle?.stop();
    this.captureStream?.getTracks().forEach((t) => t.stop());
    this.handle = null;
    this.captureStream = null;
  }
}
