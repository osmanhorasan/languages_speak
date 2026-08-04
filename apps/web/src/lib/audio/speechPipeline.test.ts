import { describe, expect, it } from "vitest";
import { isNoiseTranscript } from "@/lib/audio/speechPipeline";

describe("speechPipeline helpers", () => {
  it("isNoiseTranscript", () => {
    expect(isNoiseTranscript("[BLANK_AUDIO]")).toBe(true);
    expect(isNoiseTranscript("Okay.")).toBe(false);
  });
});
