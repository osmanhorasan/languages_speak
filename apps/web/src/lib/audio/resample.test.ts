import { describe, expect, it } from "vitest";
import { computeRms, concatFloat32, resampleFloat32 } from "@/lib/audio/resample";

describe("resampleFloat32", () => {
  it("aynı sample rate ise kopyalar", () => {
    const input = new Float32Array([0, 0.5, 1]);
    expect(resampleFloat32(input, 16000, 16000)).toBe(input);
  });

  it("48kHz → 16kHz örnekleme uzunluğunu küçültür", () => {
    const input = new Float32Array(480);
    input.fill(0.25);
    const out = resampleFloat32(input, 48000, 16000);
    expect(out.length).toBe(160);
    expect(out[0]).toBeCloseTo(0.25, 5);
  });
});

describe("computeRms", () => {
  it("sabit sinyal için RMS değerini hesaplar", () => {
    const samples = new Float32Array([0.5, 0.5, 0.5, 0.5]);
    expect(computeRms(samples)).toBeCloseTo(0.5, 5);
  });

  it("boş dizi için 0 döner", () => {
    expect(computeRms(new Float32Array())).toBe(0);
  });
});

describe("concatFloat32", () => {
  it("parçaları birleştirir", () => {
    const a = new Float32Array([1, 2]);
    const b = new Float32Array([3]);
    expect(Array.from(concatFloat32([a, b]))).toEqual([1, 2, 3]);
  });
});
