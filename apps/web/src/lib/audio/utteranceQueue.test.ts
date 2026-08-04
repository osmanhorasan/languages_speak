import { describe, expect, it, vi } from "vitest";
import { UtteranceQueue } from "./utteranceQueue";

describe("UtteranceQueue", () => {
  it("ornekleri sirayla isler", async () => {
    const order: number[] = [];
    const queue = new UtteranceQueue(async (samples) => {
      order.push(samples[0] ?? 0);
    });

    queue.enqueue(new Float32Array([1]));
    queue.enqueue(new Float32Array([2]));
    await vi.waitFor(() => expect(order).toEqual([1, 2]));
  });

  it("maxDepth asildiginda en eskiyi atar", async () => {
    let resolveFirst: (() => void) | undefined;
    const first = new Promise<void>((r) => {
      resolveFirst = r;
    });
    const processed: number[] = [];
    const onDrop = vi.fn();

    const queue = new UtteranceQueue(
      async (samples) => {
        if (samples[0] === 1) await first;
        processed.push(samples[0] ?? 0);
      },
      { maxDepth: 1, onDrop }
    );

    queue.enqueue(new Float32Array([1]));
    queue.enqueue(new Float32Array([2]));
    queue.enqueue(new Float32Array([3]));

    expect(onDrop).toHaveBeenCalled();
    resolveFirst?.();
    await vi.waitFor(() => expect(processed).toContain(3));
  });
});
