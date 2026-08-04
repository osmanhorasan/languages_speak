import {
  captureMicrophone,
  createRealtimeTranslationSession,
  type RealtimeSessionHandle,
} from "./realtimeTranslation";

export interface OutgoingPipelineOptions {
  targetLanguage: string;
  virtualMicDeviceId?: string;
  onSubtitle?: (source: string, translated: string) => void;
  onStatus?: (status: string) => void;
  onError?: (error: string) => void;
  isEnabled?: () => boolean;
}

export class OutgoingPipeline {
  private handle: RealtimeSessionHandle | null = null;
  private micStream: MediaStream | null = null;
  private sourceAccum = "";
  private translatedAccum = "";
  private muteCheckInterval: ReturnType<typeof setInterval> | null = null;

  constructor(private options: OutgoingPipelineOptions) {}

  async start(): Promise<void> {
    this.options.onStatus?.("Mikrofon açılıyor…");

    this.micStream = await captureMicrophone();

    this.options.onStatus?.("Giden çeviri oturumu açılıyor…");

    this.handle = await createRealtimeTranslationSession({
      targetLanguage: this.options.targetLanguage,
      pipeline: "outgoing",
      audioStream: this.micStream,
      outputDeviceId: this.options.virtualMicDeviceId,
      onSourceDelta: (delta) => {
        this.sourceAccum += delta;
      },
      onTranslatedDelta: (delta) => {
        this.translatedAccum += delta;
      },
      onError: (err) => this.options.onError?.(err),
    });

    this.muteCheckInterval = setInterval(() => {
      const enabled = this.options.isEnabled?.() ?? true;
      this.handle?.setMuted(!enabled);

      const src = this.sourceAccum.trim();
      const tr = this.translatedAccum.trim();
      if (src && tr) {
        this.options.onSubtitle?.(src, tr);
        this.sourceAccum = "";
        this.translatedAccum = "";
      }
    }, 400);

    this.options.onStatus?.("Giden hat aktif — Zoom mikrofonu: CABLE Output");
  }

  stop() {
    if (this.muteCheckInterval) clearInterval(this.muteCheckInterval);
    this.handle?.stop();
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.handle = null;
    this.micStream = null;
  }
}
