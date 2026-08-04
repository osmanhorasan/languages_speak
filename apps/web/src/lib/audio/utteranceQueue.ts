export interface UtteranceQueueOptions {
  maxDepth?: number;
  onDrop?: (droppedCount: number) => void;
}

export class UtteranceQueue<T = Float32Array> {
  private queue: T[] = [];
  private processing = false;
  private stopped = false;
  private readonly maxDepth: number;
  private readonly onDrop?: (droppedCount: number) => void;

  constructor(
    private readonly handler: (item: T) => Promise<void>,
    options: UtteranceQueueOptions = {}
  ) {
    this.maxDepth = options.maxDepth ?? 4;
    this.onDrop = options.onDrop;
  }

  enqueue(item: T) {
    if (this.stopped) return;
    this.queue.push(item);
    while (this.queue.length > this.maxDepth) {
      this.queue.shift();
      this.onDrop?.(1);
    }
    void this.drain();
  }

  get pending(): number {
    return this.queue.length;
  }

  get isProcessing(): boolean {
    return this.processing;
  }

  clear() {
    this.queue.length = 0;
  }

  stop() {
    this.stopped = true;
    this.clear();
  }

  private async drain() {
    if (this.processing || this.stopped) return;
    const item = this.queue.shift();
    if (!item) return;

    this.processing = true;
    try {
      await this.handler(item);
    } finally {
      this.processing = false;
      if (this.queue.length > 0) void this.drain();
    }
  }
}
