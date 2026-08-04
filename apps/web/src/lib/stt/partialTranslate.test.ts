import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/free/localApi", () => ({
  localTranslate: vi.fn(async (text: string) => `tr:${text}`),
}));

import { PartialTranslateDebouncer } from "@/lib/stt/partialTranslate";
import { localTranslate } from "@/lib/free/localApi";

describe("PartialTranslateDebouncer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("kaynak metni hemen, çeviriyi debounce sonrası gönderir", async () => {
    const events: Array<{ source: string; translated?: string }> = [];
    const debouncer = new PartialTranslateDebouncer({
      sourceLang: "tr",
      targetLang: "en",
      debounceMs: 280,
      minChars: 4,
      onPartial: (source, translated) => events.push({ source, translated }),
    });

    debouncer.push("merhaba dünya");
    expect(events).toEqual([{ source: "merhaba dünya" }]);

    await vi.advanceTimersByTimeAsync(280);
    await vi.waitFor(() => expect(localTranslate).toHaveBeenCalled());
    expect(events).toContainEqual({ source: "merhaba dünya", translated: "tr:merhaba dünya" });
  });

  it("çok kısa metin çevrilmez", async () => {
    const debouncer = new PartialTranslateDebouncer({
      sourceLang: "tr",
      targetLang: "en",
      onPartial: () => {},
    });

    debouncer.push("sel");
    await vi.advanceTimersByTimeAsync(300);
    expect(localTranslate).not.toHaveBeenCalled();
  });
});
