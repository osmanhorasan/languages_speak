import { describe, expect, it } from "vitest";
import { labelPipelineStage } from "./pipelineLabels";

describe("labelPipelineStage", () => {
  it("asamalari Turkce etiketler", () => {
    expect(labelPipelineStage("transcribing")).toBe("Ses tanınıyor");
    expect(labelPipelineStage("skipped", "gurultu")).toBe("Atlandı (gürültü / tekrar)");
  });
});
