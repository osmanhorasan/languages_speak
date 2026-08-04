import { describe, expect, it } from "vitest";
import {
  hasMinimumSpeechEnergy,
  isDuplicateTranscript,
  isNoiseTranscript,
  normalizeTranscript,
} from "./transcriptFilter";

describe("transcriptFilter", () => {
  it("normalizeTranscript bosluklari birlestirir", () => {
    expect(normalizeTranscript("  merhaba   dunya  ")).toBe("merhaba dunya");
  });

  it("isNoiseTranscript gurultu kaliplarini reddeder", () => {
    expect(isNoiseTranscript("[BLANK_AUDIO]")).toBe(true);
    expect(isNoiseTranscript("thank you")).toBe(false);
    expect(isNoiseTranscript("Tamam.")).toBe(false);
  });

  it("isDuplicateTranscript zaman penceresi disinda tekrar kabul eder", () => {
    expect(
      isDuplicateTranscript("Hello", "hello", {
        lastAtMs: Date.now() - 20000,
        windowMs: 10000,
      })
    ).toBe(false);
  });

  it("isDuplicateTranscript ayni metni yakalar", () => {
    expect(isDuplicateTranscript("Hello", "hello")).toBe(true);
    expect(isDuplicateTranscript("Hello", "Hi")).toBe(false);
  });

  it("hasMinimumSpeechEnergy dusuk enerjiyi reddeder", () => {
    const quiet = new Float32Array(1000);
    quiet.fill(0.001);
    const loud = new Float32Array(1000);
    loud.fill(0.05);
    expect(hasMinimumSpeechEnergy(quiet)).toBe(false);
    expect(hasMinimumSpeechEnergy(loud)).toBe(true);
  });
});
