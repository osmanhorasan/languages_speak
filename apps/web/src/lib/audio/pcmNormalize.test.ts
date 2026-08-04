import { describe, expect, it } from "vitest";
import { normalizePcmForStt } from "./pcmNormalize";
import { computeRms } from "./resample";

describe("normalizePcmForStt", () => {
  it("sessiz sesi oldugu gibi birakir", () => {
    const quiet = new Float32Array(1000);
    quiet.fill(0.0001);
    expect(normalizePcmForStt(quiet)).toBe(quiet);
  });

  it("dusuk sesi yukseltir", () => {
    const quiet = new Float32Array(1000);
    quiet.fill(0.01);
    const out = normalizePcmForStt(quiet, 0.05, 8);
    expect(computeRms(out)).toBeGreaterThan(computeRms(quiet));
  });
});
