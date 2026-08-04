import { describe, expect, it } from "vitest";
import {
  computeIncomingSpeechThreshold,
  computeOutgoingSpeechThreshold,
} from "./adaptiveVad";

describe("computeIncomingSpeechThreshold", () => {
  it("cable sesi icin giden hattan daha dusuk esik uretir", () => {
    const avgRms = 0.008;
    const peakRms = 0.02;
    const incoming = computeIncomingSpeechThreshold(avgRms, peakRms);
    const outgoing = Math.min(Math.max(avgRms * 4, peakRms * 0.45, 0.004), 0.035);
    expect(incoming).toBeLessThan(outgoing);
  });

  it("sessiz cable + konusma peak ile konusmayi algilar", () => {
    const threshold = computeIncomingSpeechThreshold(0.002, 0.015);
    expect(0.015).toBeGreaterThan(threshold);
  });

  it("giden mikrofon esigi gelenden daha dusuk cap kullanir", () => {
    const avgRms = 0.012;
    const peakRms = 0.04;
    const outgoing = computeOutgoingSpeechThreshold(avgRms, peakRms);
    const incoming = computeIncomingSpeechThreshold(avgRms, peakRms);
    expect(outgoing).toBeLessThanOrEqual(0.011);
    expect(outgoing).toBeLessThan(incoming);
  });
});
