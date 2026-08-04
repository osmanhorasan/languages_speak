import { describe, expect, it, vi, beforeEach } from "vitest";
import request from "supertest";

vi.mock("./localAi.js", () => ({
  initLocalAi: vi.fn(async () => {}),
  preloadPair: vi.fn(async () => {}),
  translateLocal: vi.fn(async (text: string) => (text === "merhaba" ? "hello" : text)),
  translateLocalFast: vi.fn(async (text: string) => (text === "merhaba" ? "hello-fast" : text)),
  getGpuInfo: vi.fn(() => ({ device: "cpu-wasm", mode: "auto", providers: ["wasm"] })),
}));

vi.mock("./sherpaModels.js", () => ({
  getSherpaStatus: vi.fn(() => ({
    ready: true,
    provider: "cpu",
    threads: 4,
    models: [
      { lang: "en", label: "EN", hint: "test", sizeMb: 73, installed: true, path: "/en" },
      { lang: "tr", label: "TR", hint: "test", sizeMb: 147, installed: true, path: "/tr" },
    ],
  })),
  listSherpaModels: vi.fn(() => [
    { lang: "en", label: "EN", hint: "test", sizeMb: 73, installed: true, path: "/en" },
    { lang: "tr", label: "TR", hint: "test", sizeMb: 147, installed: true, path: "/tr" },
  ]),
}));

vi.mock("./sherpaInstallService.js", () => ({
  isSherpaInstallRunning: vi.fn(() => false),
  runSherpaInstall: vi.fn(async () => 0),
}));

vi.mock("./sherpaTts.js", () => ({
  synthesizeSherpaTts: vi.fn(async () => null),
  isSherpaTtsAvailable: vi.fn(() => false),
}));

vi.mock("./edgeTts.js", () => ({
  synthesizeEdgeTts: vi.fn(async () => Buffer.from("ID3")),
}));

vi.mock("./ttsCascade.js", () => ({
  synthesizeTtsCascade: vi.fn(async () => ({
    audio: Buffer.from("RIFF"),
    contentType: "audio/wav",
    provider: "sapi",
  })),
}));

vi.mock("./engineStatus.js", () => ({
  getEngineStatus: vi.fn(async () => ({
    tts: { edge: { onlinePreferred: true }, sherpa: { ready: false } },
    stt: { whisper: { available: false, device: "cpu" } },
    translate: { nllb: { available: false } },
  })),
}));

vi.mock("./whisperStt.js", () => ({
  isWhisperAvailable: vi.fn(() => false),
  getWhisperDevice: vi.fn(() => "cpu"),
  transcribeWhisper: vi.fn(async () => null),
}));

vi.mock("./nllbTranslate.js", () => ({
  isNllbAvailable: vi.fn(() => false),
  translateNllb: vi.fn(async () => null),
}));

vi.mock("./localTts.js", () => ({
  synthesizeLocalSpeech: vi.fn(async () => Buffer.from("RIFF")),
  hasNativeVoiceForLanguage: vi.fn(async () => true),
  listInstalledVoices: vi.fn(async () => [
    { name: "Microsoft Zira Desktop", culture: "en-US", gender: "Female", enabled: true },
  ]),
  normalizeTtsGender: vi.fn((g: string) => (g === "male" ? "male" : "female")),
  normalizeTtsRate: vi.fn((r: unknown) => Number(r) || 0),
}));

const mockProgress = {
  id: "install-test",
  status: "idle" as const,
  overallPercent: 0,
  currentStepId: null,
  currentStepLabel: "",
  steps: [],
  logs: [],
  error: null,
  result: null,
  options: null,
};

vi.mock("./installerService.js", () => ({
  getInstallEnvironment: vi.fn(async () => ({
    nodeVersion: "v20.0.0",
    nodeBundled: true,
    nodeBundledVersion: "v20.18.1",
    nodeRuntimeReady: true,
    nodeModules: true,
    distBuilt: false,
    vbcable: true,
    projectRoot: "C:\\test",
  })),
  getInstallProgress: vi.fn(() => mockProgress),
  isInstallRunning: vi.fn(() => false),
  startInstallJob: vi.fn(async () => ({
    ...mockProgress,
    status: "running",
    overallPercent: 12,
    currentStepLabel: "Ortam kontrolü",
  })),
  subscribeInstallStream: vi.fn(),
}));

const { createApp } = await import("./app.js");

describe("API integration", () => {
  const app = createApp({ production: false });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET /api/health yapısı", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.stt).toBe("sherpa+whisper");
    expect(res.body.sherpa.ready).toBe(true);
    expect(res.body.gpu.device).toBe("cpu-wasm");
  });

  it("GET /api/stt/status", async () => {
    const res = await request(app).get("/api/stt/status");
    expect(res.status).toBe(200);
    expect(res.body.ready).toBe(true);
    expect(res.body.models).toHaveLength(2);
  });

  it("GET /api/stt/models", async () => {
    const res = await request(app).get("/api/stt/models");
    expect(res.status).toBe(200);
    expect(res.body.models).toHaveLength(2);
  });

  it("POST /api/stt/install", async () => {
    const res = await request(app).post("/api/stt/install");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it("POST /api/translate-local boş metin", async () => {
    const res = await request(app)
      .post("/api/translate-local")
      .send({ text: "   ", source: "tr", target: "en" });
    expect(res.status).toBe(200);
    expect(res.body.translated).toBe("");
  });

  it("POST /api/translate-local çeviri döner", async () => {
    const res = await request(app)
      .post("/api/translate-local")
      .send({ text: "merhaba", source: "tr", target: "en" });
    expect(res.status).toBe(200);
    expect(res.body.translated).toBe("hello");
  });

  it("POST /api/translate-local mode=fast Google öncelikli yol", async () => {
    const { translateLocalFast } = await import("./localAi.js");
    const res = await request(app)
      .post("/api/translate-local")
      .send({ text: "merhaba", source: "tr", target: "en", mode: "fast" });
    expect(res.status).toBe(200);
    expect(res.body.translated).toBe("hello-fast");
    expect(translateLocalFast).toHaveBeenCalledWith("merhaba", "tr", "en");
  });

  it("POST /api/speak metin ile çeviri+TTS", async () => {
    const res = await request(app).post("/api/speak").send({
      text: "merhaba",
      sourceLang: "tr",
      targetLang: "en",
      ttsLang: "en",
      sttMs: 120,
    });
    expect(res.status).toBe(200);
    expect(res.body.text).toBe("merhaba");
    expect(res.body.translated).toBeTruthy();
    expect(res.body.audioBase64).toBeTruthy();
    expect(res.body.timing.sttMs).toBe(120);
  });

  it("POST /api/speak boş metin 400", async () => {
    const res = await request(app).post("/api/speak").send({ text: "" });
    expect(res.status).toBe(400);
  });

  it("POST /api/tts boş metin 400", async () => {
    const res = await request(app).post("/api/tts").send({ text: "" });
    expect(res.status).toBe(400);
  });

  it("POST /api/tts gender parametresini iletir", async () => {
    const { synthesizeTtsCascade } = await import("./ttsCascade.js");
    const res = await request(app)
      .post("/api/tts")
      .send({ text: "test", language: "en", gender: "male" });
    expect(res.status).toBe(200);
    expect(synthesizeTtsCascade).toHaveBeenCalledWith("test", "en", "male", 0);
  });

  it("GET /api/tts/voices", async () => {
    const res = await request(app).get("/api/tts/voices");
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.voices)).toBe(true);
  });

  it("GET /api/install/environment", async () => {
    const res = await request(app).get("/api/install/environment");
    expect(res.status).toBe(200);
    expect(res.body.vbcable).toBe(true);
  });

  it("POST /api/install/start kurulum başlatır", async () => {
    const res = await request(app)
      .post("/api/install/start")
      .send({ installVbcable: false, installDeps: false, preloadSherpa: false });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("running");
  });
});
