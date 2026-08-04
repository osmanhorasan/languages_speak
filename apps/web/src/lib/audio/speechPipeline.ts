import type { TtsVoiceGender } from "../constants";

export type PipelineDirection = "incoming" | "outgoing";

export type PipelineStage =
  | "transcribing"
  | "translating"
  | "synthesizing"
  | "playing"
  | "done"
  | "skipped";

export { isNoiseTranscript } from "./transcriptFilter";

export interface ProcessSpeechOptions {
  samples: Float32Array;
  sourceLang: string;
  targetLang: string;
  direction?: PipelineDirection;
  outputDeviceId?: string;
  voiceGender?: TtsVoiceGender;
  lastText?: string;
  lastTextAtMs?: number;
  onSubtitle?: (source: string, translated: string) => void;
  onStage?: (stage: PipelineStage, detail?: string) => void;
  subtitleBeforeTts?: boolean;
}

export interface ProcessSpeechResult {
  source: string;
  translated: string;
  skipped: boolean;
  stage?: PipelineStage;
}
