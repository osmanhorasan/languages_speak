import { fetchTtsBlob, localTranslate, playAudioToDevice, finalizeSttWhisper, type TranslateMode } from "../free/localApi";
import type { TtsVoiceGender } from "../constants";
import {
  hasMinimumSpeechEnergy,
  isDuplicateTranscript,
  isNoiseTranscript,
  normalizeTranscript,
} from "../audio/transcriptFilter";
import { normalizePcmForStt } from "../audio/pcmNormalize";
import {
  getSpeechQualityConfig,
  type SpeechQualityConfig,
  type SpeechQualityPreset,
} from "../audio/speechQuality";
import { UtteranceQueue } from "../audio/utteranceQueue";
import { PartialTranslateDebouncer } from "./partialTranslate";
import { SttStreamClient } from "./sttStreamClient";
import type { PipelineDirection, PipelineStage } from "../audio/speechPipeline";

export interface StreamingSpeechOptions {
  sourceLang: string;
  targetLang: string;
  direction?: PipelineDirection;
  outputDeviceId?: string;
  voiceGender?: TtsVoiceGender;
  lastText?: string;
  lastTextAtMs?: number;
  speechQuality?: SpeechQualityPreset | SpeechQualityConfig;
  onPartialSubtitle?: (source: string, translated?: string) => void;
  onSubtitle?: (source: string, translated: string) => void;
  onStage?: (stage: PipelineStage, detail?: string) => void;
  onTiming?: (timing: { sttMs: number; translateMs: number; ttsMs: number }) => void;
  onQueueState?: (depth: number, processing: boolean) => void;
  subtitleBeforeTts?: boolean;
  onError?: (message: string) => void;
  /** VAD biriken sesi zorla gönder (CABLE sürekli konuşma). */
  onForceFlush?: () => void;
  /** Konuşma parçası üst sınırı — ms (gelen hat daha kısa). */
  utteranceWatchdogMs?: number;
  /** ptt | segment = yalnızca parça sonunda toplu STT; vad = canlı akış (eski). */
  speechInputMode?: "ptt" | "segment" | "vad";
  /** ptt sırasında canlı partial göster (konuşurken anlık yazı) — final yine tam buffer'dan. */
  livePartials?: boolean;
}

interface FinalJob {
  text: string;
  sttMs: number;
}

function resolveQuality(
  speechQuality: SpeechQualityPreset | SpeechQualityConfig | undefined
): SpeechQualityConfig {
  if (typeof speechQuality === "string") return getSpeechQualityConfig(speechQuality);
  return speechQuality ?? getSpeechQualityConfig("balanced");
}

function resolveTranslateMode(
  speechQuality: SpeechQualityPreset | SpeechQualityConfig | undefined
): TranslateMode {
  return speechQuality === "fast" ? "fast" : "quality";
}

interface SttIngressJob {
  samples: Float32Array;
  durationSec: number;
}

export class StreamingSpeechHandler {
  private readonly stt = new SttStreamClient();
  private readonly speakQueue: UtteranceQueue<FinalJob>;
  private readonly sttIngressQueue: UtteranceQueue<SttIngressJob>;
  private readonly options: StreamingSpeechOptions;
  private readonly partialTranslate: PartialTranslateDebouncer;
  private connected = false;
  private capturing = false;
  private liveCapturing = false;
  private utteranceActive = false;
  private utteranceWatchdog: ReturnType<typeof setTimeout> | null = null;
  private finalWatchdog: ReturnType<typeof setTimeout> | null = null;
  private lastFinalText = "";
  private lastFinalAt = 0;

  constructor(options: StreamingSpeechOptions) {
    this.options = options;
    this.partialTranslate = new PartialTranslateDebouncer({
      sourceLang: options.sourceLang,
      targetLang: options.targetLang,
      mode: "fast",
      onPartial: (source, translated) => {
        this.options.onPartialSubtitle?.(source, translated);
      },
      onError: (message) => this.options.onError?.(message),
    });
    this.speakQueue = new UtteranceQueue(async (job) => {
      await this.processFinal(job);
    });
    this.sttIngressQueue = new UtteranceQueue(async (job) => {
      await this.runSttUtterance(job.samples, job.durationSec);
    });
  }

  async prepare(): Promise<void> {
    if (this.connected) return;
    await this.stt.connect(this.options.sourceLang, {
      onPartial: (text, _ms) => {
        this.partialTranslate.push(text);
        this.options.onStage?.("transcribing");
      },
      onFinal: (text, sttMs) => {
        this.clearFinalWatchdog();
        this.clearUtteranceWatchdog();
        this.capturing = false;
        this.utteranceActive = false;
        this.partialTranslate.reset();
        this.emitQueueState();
        const normalized = normalizeTranscript(text);
        if (!normalized) {
          this.options.onStage?.("skipped", "bos_metin");
          this.options.onStage?.("done");
          return;
        }
        this.speakQueue.enqueue({ text: normalized, sttMs });
        this.emitQueueState();
      },
      onError: (message) => {
        this.clearFinalWatchdog();
        this.clearUtteranceWatchdog();
        this.capturing = false;
        this.utteranceActive = false;
        this.connected = false;
        this.options.onStage?.("done");
        this.options.onError?.(message);
      },
    });
    this.connected = true;
  }

  onSpeechStart(): void {
    if (this.capturing) return;
    const batchOnly =
      this.options.speechInputMode === "ptt" || this.options.speechInputMode === "segment";
    this.capturing = !batchOnly;
    this.utteranceActive = true;
    this.partialTranslate.reset();
    this.options.onStage?.("transcribing");

    if (batchOnly && this.options.livePartials) {
      this.liveCapturing = true;
      void this.prepare().then(() => this.stt.resetSession());
    } else {
      void this.prepare();
    }

    if (!batchOnly) this.armUtteranceWatchdog();
  }

  private armUtteranceWatchdog(): void {
    this.clearUtteranceWatchdog();
    const ms = this.options.utteranceWatchdogMs ?? 4500;
    this.utteranceWatchdog = setTimeout(() => {
      if (!this.utteranceActive) return;
      void this.forceEndUtterance();
    }, ms);
  }

  private armFinalWatchdog(): void {
    this.clearFinalWatchdog();
    this.finalWatchdog = setTimeout(() => {
      if (!this.utteranceActive) return;
      this.utteranceActive = false;
      this.partialTranslate.reset();
      this.options.onStage?.("skipped", "zaman_asimi");
      this.options.onStage?.("done");
      this.emitQueueState();
    }, 4000);
  }

  private clearUtteranceWatchdog(): void {
    if (this.utteranceWatchdog) clearTimeout(this.utteranceWatchdog);
    this.utteranceWatchdog = null;
  }

  private clearFinalWatchdog(): void {
    if (this.finalWatchdog) clearTimeout(this.finalWatchdog);
    this.finalWatchdog = null;
  }

  private async forceEndUtterance(): Promise<void> {
    if (!this.utteranceActive) return;
    if (this.options.onForceFlush) {
      this.options.onForceFlush();
      return;
    }
    await this.prepare();
    this.stt.endUtterance();
    this.armFinalWatchdog();
  }

  private emitQueueState(): void {
    const depth = this.speakQueue.pending;
    const processing = this.speakQueue.isProcessing || this.utteranceActive;
    this.options.onQueueState?.(depth, processing);
  }

  onPcmFrame(samples: Float32Array): void {
    if (this.options.speechInputMode === "vad") {
      if (!this.capturing) return;
      void this.prepare().then(() => this.stt.sendChunk(samples));
      return;
    }
    if (this.liveCapturing) {
      void this.prepare().then(() => this.stt.sendChunk(samples));
    }
  }

  async onUtterance(samples: Float32Array, durationSec: number): Promise<void> {
    this.capturing = false;
    this.liveCapturing = false;
    this.clearUtteranceWatchdog();
    this.sttIngressQueue.enqueue({ samples, durationSec });
  }

  private async runSttUtterance(samples: Float32Array, durationSec: number): Promise<void> {
    const quality = resolveQuality(this.options.speechQuality);
    const minMs =
      this.options.direction === "incoming"
        ? quality.incomingMinSpeechMs
        : quality.outgoingMinSpeechMs;

    if (durationSec * 1000 < minMs) {
      this.resetUtterance("cok_kisa");
      return;
    }
    if (samples.length < 16000 * 0.25) {
      this.resetUtterance("cok_kisa");
      return;
    }

    const sttSamples = normalizePcmForStt(
      samples,
      quality.normalizeTargetRms,
      quality.normalizeMaxGain
    );

    if (
      !hasMinimumSpeechEnergy(
        sttSamples,
        quality.minSpeechRms * (this.options.direction === "incoming" ? 0.45 : 1)
      )
    ) {
      this.resetUtterance("dusuk_enerji");
      return;
    }

    await this.prepare();
    this.options.onStage?.("transcribing");

    // Final STT: Whisper turbo (GPU) öncelikli; yoksa Sherpa finalize.
    const t0 = Date.now();
    try {
      const whisper = await finalizeSttWhisper(sttSamples, this.options.sourceLang);
      if (whisper?.text) {
        this.clearFinalWatchdog();
        this.clearUtteranceWatchdog();
        this.capturing = false;
        this.utteranceActive = false;
        this.partialTranslate.reset();
        const normalized = normalizeTranscript(whisper.text);
        if (!normalized) {
          this.options.onStage?.("skipped", "bos_metin");
          this.options.onStage?.("done");
          this.emitQueueState();
          return;
        }
        this.speakQueue.enqueue({
          text: normalized,
          sttMs: whisper.ms || Date.now() - t0,
        });
        this.emitQueueState();
        return;
      }
    } catch {
      /* Sherpa yedeğine düş */
    }

    this.stt.resetSession();
    this.stt.sendSamples(sttSamples);
    this.stt.endUtterance();
    this.armFinalWatchdog();
  }

  private resetUtterance(detail?: string): void {
    this.capturing = false;
    this.liveCapturing = false;
    this.clearUtteranceWatchdog();
    this.clearFinalWatchdog();
    this.utteranceActive = false;
    this.partialTranslate.reset();
    if (detail) this.options.onStage?.("skipped", detail);
    this.options.onStage?.("done");
    this.emitQueueState();
  }

  stop(): void {
    this.clearUtteranceWatchdog();
    this.clearFinalWatchdog();
    this.speakQueue.stop();
    this.sttIngressQueue.stop();
    this.partialTranslate.reset();
    this.stt.close();
    this.connected = false;
    this.capturing = false;
    this.utteranceActive = false;
  }

  private async processFinal(job: FinalJob): Promise<void> {
    const {
      sourceLang,
      targetLang,
      direction,
      outputDeviceId,
      voiceGender = "female",
      subtitleBeforeTts = true,
      onSubtitle,
      onStage,
      onTiming,
    } = this.options;

    try {
      const quality = resolveQuality(this.options.speechQuality);
      const translateMode = resolveTranslateMode(this.options.speechQuality);
      const text = job.text;

      if (
        isNoiseTranscript(text) ||
        isDuplicateTranscript(text, this.lastFinalText, {
          lastAtMs: this.lastFinalAt,
          windowMs: quality.duplicateWindowMs,
        })
      ) {
        onStage?.("skipped", "gurultu");
        onStage?.("done");
        this.emitQueueState();
        return;
      }

      onStage?.("translating");

      const t1 = Date.now();
      const translated = normalizeTranscript(
        await localTranslate(text, sourceLang, targetLang, translateMode)
      );
      const translateMs = Date.now() - t1;

      if (!translated || isNoiseTranscript(translated)) {
        onStage?.("skipped", "ceviri_bos");
        onStage?.("done");
        this.emitQueueState();
        return;
      }

      if (subtitleBeforeTts) {
        onSubtitle?.(text, translated);
      }

      if (direction === "outgoing" && !outputDeviceId) {
        onStage?.("skipped", "sanal_mic_yok");
        onStage?.("done");
        this.emitQueueState();
        return;
      }

      if (direction === "incoming" && !outputDeviceId) {
        onStage?.("skipped", "kulaklik_yok");
        onStage?.("done");
        this.emitQueueState();
        return;
      }

      onStage?.("synthesizing");
      const playbackTarget = direction === "outgoing" ? "exact" : "headphone";
      const sentences = splitTranslatedSentences(translated);
      let ttsMs = 0;
      onStage?.("playing");
      for (const sentence of sentences) {
        const tSynth = Date.now();
        const audioBlob = await fetchTtsBlob(sentence, targetLang, voiceGender, quality.ttsRate);
        ttsMs += Date.now() - tSynth;
        try {
          await playAudioToDevice(audioBlob, outputDeviceId, playbackTarget);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          onStage?.("skipped", "ses_oynatma");
          this.options.onError?.(message);
          onStage?.("done");
          this.emitQueueState();
          return;
        }
      }

      onTiming?.({
        sttMs: job.sttMs,
        translateMs,
        ttsMs,
      });

      onStage?.("done");
      this.emitQueueState();

      this.lastFinalText = text;
      this.lastFinalAt = Date.now();

      if (!subtitleBeforeTts) {
        onSubtitle?.(text, translated);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      onStage?.("skipped", "pipeline_hatasi");
      this.options.onError?.(message);
      onStage?.("done");
      this.emitQueueState();
    }
  }
}

function splitTranslatedSentences(text: string): string[] {
  const matches = text.match(/[^.!?…]+[.!?…]+|\S[^.!?…]*$/g);
  if (!matches || matches.length === 0) return [text.trim()].filter(Boolean);
  const parts = matches.map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [text.trim()];
}
