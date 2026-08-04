import { describe, expect, it } from "vitest";
import { shouldBlockIncomingCapture, shouldPauseOutgoingMic } from "./incomingGuard";
import type { PipelineActivity } from "@/store/appStore";

const idle: PipelineActivity = {
  stage: "idle",
  detail: null,
  queueDepth: 0,
  processing: false,
  statusMessage: null,
};

describe("shouldBlockIncomingCapture", () => {
  it("PTT konusurken gelen hat durur", () => {
    expect(
      shouldBlockIncomingCapture({
        pushToTalk: true,
        isSpeaking: true,
        outgoing: idle,
        muteUntilMs: 0,
      })
    ).toBe(true);
  });

  it("giden hat TTS oynatirken gelen hat durur", () => {
    expect(
      shouldBlockIncomingCapture({
        pushToTalk: true,
        isSpeaking: false,
        outgoing: { ...idle, stage: "playing" },
        muteUntilMs: 0,
      })
    ).toBe(true);
  });

  it("giden hat yalnizca tanirken gelen hat acik kalir", () => {
    expect(
      shouldBlockIncomingCapture({
        pushToTalk: false,
        isSpeaking: false,
        outgoing: { ...idle, stage: "transcribing", processing: true },
        muteUntilMs: 0,
      })
    ).toBe(false);
  });

  it("giden islem bittikten sonra kisa sure daha durur", () => {
    expect(
      shouldBlockIncomingCapture({
        pushToTalk: true,
        isSpeaking: false,
        outgoing: { ...idle, stage: "done" },
        muteUntilMs: Date.now() + 500,
      })
    ).toBe(true);
  });
});

describe("shouldPauseOutgoingMic", () => {
  it("TTS oynatirken giden mikrofon VAD durur", () => {
    expect(
      shouldPauseOutgoingMic({ ...idle, stage: "playing" })
    ).toBe(true);
  });

  it("beklemede mikrofon acik", () => {
    expect(shouldPauseOutgoingMic(idle)).toBe(false);
  });
});
