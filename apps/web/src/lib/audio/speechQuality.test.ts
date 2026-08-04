import { describe, expect, it } from "vitest";
import { getSpeechQualityConfig } from "./speechQuality";

describe("getSpeechQualityConfig", () => {
  it("accurate mod daha uzun sessizlik bekler", () => {
    const accurate = getSpeechQualityConfig("accurate");
    const fast = getSpeechQualityConfig("fast");
    expect(accurate.incomingSilenceMs).toBeGreaterThan(fast.incomingSilenceMs);
    expect(accurate.minSpeechRms).toBeLessThan(fast.minSpeechRms);
  });

  it("fast mod agresif VAD ve hızlı TTS kullanır", () => {
    const fast = getSpeechQualityConfig("fast");
    expect(fast.incomingSilenceMs).toBe(480);
    expect(fast.outgoingSilenceMs).toBe(420);
    expect(fast.ttsRate).toBe(3);
    expect(fast.duplicateWindowMs).toBe(3500);
  });
});
