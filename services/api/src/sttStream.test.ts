import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { createServer, type Server } from "http";
import WebSocket from "ws";
import { attachSttWebSocket } from "./sttStream.js";

vi.mock("./sherpaOnnx.js", () => {
  class MockSession {
    private text = "";
    acceptChunk(_samples: Float32Array) {
      this.text = "merhaba";
      return { partial: this.text, ms: 42 };
    }
    finalize() {
      return { text: this.text, ms: 99 };
    }
    reset() {
      this.text = "";
    }
  }

  return {
    SherpaStreamSession: MockSession,
    isSherpaAvailable: vi.fn(() => true),
  };
});

describe("sttStream websocket", () => {
  let server: Server;
  let port: number;

  beforeEach(async () => {
    server = createServer();
    attachSttWebSocket(server);
    await new Promise<void>((resolve) => {
      server.listen(0, () => {
        const addr = server.address();
        port = typeof addr === "object" && addr ? addr.port : 0;
        resolve();
      });
    });
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it("config + chunk + utterance_end ile final döner", async () => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/api/stt/stream`);
    const messages: Array<Record<string, unknown>> = [];

    await new Promise<void>((resolve, reject) => {
      ws.on("open", () => {
        ws.send(JSON.stringify({ type: "config", lang: "tr" }));
      });
      ws.on("message", (data) => {
        messages.push(JSON.parse(data.toString()));
        const last = messages[messages.length - 1];
        if (last.type === "ready") {
          const samples = new Float32Array(1600);
          ws.send(Buffer.from(samples.buffer));
          ws.send(JSON.stringify({ type: "utterance_end" }));
        }
        if (last.type === "final") {
          resolve();
        }
      });
      ws.on("error", reject);
    });

    ws.close();

    expect(messages.some((m) => m.type === "partial")).toBe(true);
    expect(messages.some((m) => m.type === "final" && m.text === "merhaba")).toBe(true);
  });
});
