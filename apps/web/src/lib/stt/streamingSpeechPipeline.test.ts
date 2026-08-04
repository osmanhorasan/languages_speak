import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/free/localApi", () => ({
  speakFromText: vi.fn(),
  localTranslate: vi.fn(async () => "hello"),
  fetchTtsBlob: vi.fn(async () => new Blob(["RIFF"], { type: "audio/wav" })),
  playAudioToDevice: vi.fn(async () => {}),
}));

vi.mock("@/lib/stt/sttStreamClient", () => ({
  SttStreamClient: vi.fn().mockImplementation(() => {
    let callbacks: {
      onFinal?: (text: string, ms: number) => void;
    } = {};
    return {
      connect: vi.fn(async (_lang: string, cbs: typeof callbacks) => {
        callbacks = cbs;
      }),
      sendChunk: vi.fn(),
      sendSamples: vi.fn(),
      resetSession: vi.fn(),
      endUtterance: vi.fn(() => callbacks.onFinal?.("merhaba", 80)),
      close: vi.fn(),
    };
  }),
}));

import { StreamingSpeechHandler } from "@/lib/stt/streamingSpeechPipeline";
import { localTranslate, fetchTtsBlob, playAudioToDevice } from "@/lib/free/localApi";

describe("StreamingSpeechHandler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("kısa utterance atlanır", async () => {
    const handler = new StreamingSpeechHandler({
      sourceLang: "tr",
      targetLang: "en",
      direction: "incoming",
    });
    await handler.onUtterance(new Float32Array(1000), 0.1);
    expect(localTranslate).not.toHaveBeenCalled();
  });

  it("utterance_end sonrası çeviri ve TTS ayrı çağrılır", async () => {
    const onSubtitle = vi.fn();
    const handler = new StreamingSpeechHandler({
      sourceLang: "tr",
      targetLang: "en",
      direction: "outgoing",
      outputDeviceId: "virtual-mic",
      onSubtitle,
    });

    const samples = new Float32Array(16000 * 2);
    samples.fill(0.05);
    await handler.prepare();
    await handler.onUtterance(samples, 2);

    await vi.waitFor(() => expect(localTranslate).toHaveBeenCalled(), { timeout: 2000 });
    await vi.waitFor(() => expect(playAudioToDevice).toHaveBeenCalled(), { timeout: 2000 });
    expect(fetchTtsBlob).toHaveBeenCalled();
    expect(onSubtitle).toHaveBeenCalledWith("merhaba", "hello");
  });

  it("altyazı TTS oynatmadan önce gösterilir", async () => {
    const order: string[] = [];
    const onSubtitle = vi.fn(() => order.push("subtitle"));
    vi.mocked(playAudioToDevice).mockImplementation(async () => {
      order.push("play");
    });

    const handler = new StreamingSpeechHandler({
      sourceLang: "tr",
      targetLang: "en",
      direction: "outgoing",
      outputDeviceId: "virtual-mic",
      onSubtitle,
    });

    const samples = new Float32Array(16000 * 2);
    samples.fill(0.05);
    await handler.prepare();
    await handler.onUtterance(samples, 2);

    await vi.waitFor(() => expect(playAudioToDevice).toHaveBeenCalled(), { timeout: 2000 });
    expect(order.indexOf("subtitle")).toBeLessThan(order.indexOf("play"));
  });
});
