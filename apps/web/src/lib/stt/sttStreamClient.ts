import { sttStreamWsUrl } from "./sherpaApi";

export interface SttStreamCallbacks {
  onPartial?: (text: string, ms: number) => void;
  onFinal?: (text: string, ms: number) => void;
  onReady?: (lang: string) => void;
  onError?: (message: string) => void;
}

interface SttServerMessage {
  type?: string;
  text?: string;
  ms?: number;
  message?: string;
  lang?: string;
}

export class SttStreamClient {
  private ws: WebSocket | null = null;
  private lang = "en";
  private connectPromise: Promise<void> | null = null;
  private callbacks: SttStreamCallbacks = {};
  private endUtteranceAt = 0;
  private intentionalClose = false;

  async connect(lang: string, callbacks: SttStreamCallbacks = {}): Promise<void> {
    this.callbacks = callbacks;
    const langChanged = this.lang !== lang;
    this.lang = lang;

    if (this.ws?.readyState === WebSocket.OPEN) {
      if (langChanged) this.sendConfig();
      return;
    }

    if (this.connectPromise) {
      await this.connectPromise;
      if (langChanged) this.sendConfig();
      return;
    }

    this.connectPromise = new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(sttStreamWsUrl());
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      ws.onopen = () => {
        this.sendConfig();
        resolve();
      };

      ws.onerror = () => {
        this.connectPromise = null;
        reject(new Error("STT WebSocket bağlantısı kurulamadı"));
      };

      ws.onclose = () => {
        this.ws = null;
        this.connectPromise = null;
        if (!this.intentionalClose) {
          this.callbacks.onError?.("STT bağlantısı kapandı");
        }
        this.intentionalClose = false;
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        try {
          const msg = JSON.parse(event.data) as SttServerMessage;
          if (msg.type === "partial" && msg.text) {
            this.callbacks.onPartial?.(msg.text, msg.ms ?? 0);
          } else if (msg.type === "final") {
            const finalMs =
              this.endUtteranceAt > 0 ? Date.now() - this.endUtteranceAt : (msg.ms ?? 0);
            this.endUtteranceAt = 0;
            this.callbacks.onFinal?.(msg.text ?? "", finalMs);
          } else if (msg.type === "ready" && msg.lang) {
            this.callbacks.onReady?.(msg.lang);
          } else if (msg.type === "error") {
            this.callbacks.onError?.(msg.message ?? "STT hatası");
          }
        } catch {
          /* ignore malformed */
        }
      };
    });

    try {
      await this.connectPromise;
    } finally {
      this.connectPromise = null;
    }
  }

  setLanguage(lang: string): void {
    this.lang = lang;
    this.sendConfig();
  }

  resetSession(): void {
    this.sendConfig();
  }

  sendChunk(samples: Float32Array): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const copy = new Float32Array(samples);
    this.ws.send(copy.buffer);
  }

  sendSamples(samples: Float32Array, frameSize = 4096): void {
    for (let i = 0; i < samples.length; i += frameSize) {
      this.sendChunk(samples.subarray(i, Math.min(i + frameSize, samples.length)));
    }
  }

  endUtterance(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.endUtteranceAt = Date.now();
    this.ws.send(JSON.stringify({ type: "utterance_end" }));
  }

  close(): void {
    this.intentionalClose = true;
    this.ws?.close();
    this.ws = null;
    this.connectPromise = null;
  }

  private sendConfig(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: "config", lang: this.lang }));
  }
}
