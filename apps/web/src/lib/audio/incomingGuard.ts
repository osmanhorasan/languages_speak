import type { PipelineActivity } from "@/store/appStore";

/** Giden TTS çalarken mikrofon VAD duraklat — kendi çevirisini tekrar algılamasın. */
export function shouldPauseOutgoingMic(outgoing: PipelineActivity): boolean {
  return outgoing.stage === "playing" || outgoing.stage === "synthesizing";
}

/** Giden hat işlerken gelen VAD duraklat — yalnızca sanal mic'e ses giderken (geri besleme). */
export function shouldBlockIncomingCapture(opts: {
  pushToTalk: boolean;
  isSpeaking: boolean;
  outgoing: PipelineActivity;
  muteUntilMs: number;
}): boolean {
  if (opts.pushToTalk && opts.isSpeaking) return true;

  const { outgoing, muteUntilMs } = opts;
  if (outgoing.stage === "playing") return true;
  if (Date.now() < muteUntilMs) return true;

  return false;
}

export const INCOMING_MUTE_AFTER_OUTGOING_MS = 450;
