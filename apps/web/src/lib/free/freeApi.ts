import { apiUrl } from "../apiClient";
import { resolvePhysicalOutputDevice } from "../deviceAutoSelect";
import type { TtsVoiceGender } from "../constants";

export interface InstalledTtsVoice {
  name: string;
  culture: string;
  gender: "Female" | "Male" | "Neutral";
  enabled?: boolean;
}

export interface SherpaTtsVoiceStatus {
  id: "en-female" | "en-male" | "tr-female" | "tr-male";
  lang: "en" | "tr";
  gender: "female" | "male";
  label: string;
  sizeMb: number;
  installed: boolean;
  installing?: boolean;
}

export async function fetchTtsModels(): Promise<SherpaTtsVoiceStatus[]> {
  const res = await fetch(apiUrl("/api/tts/models"));
  const data = (await res.json().catch(() => ({}))) as {
    voices?: SherpaTtsVoiceStatus[];
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? "Yerel TTS model listesi alınamadı");
  return data.voices ?? [];
}

export async function installTtsModel(
  voiceId: SherpaTtsVoiceStatus["id"]
): Promise<SherpaTtsVoiceStatus[]> {
  const res = await fetch(apiUrl("/api/tts/models/install"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ voiceId }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    voices?: SherpaTtsVoiceStatus[];
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ?? "Model indirilemedi");
  return data.voices ?? [];
}

export async function fetchInstalledTtsVoices(): Promise<InstalledTtsVoice[]> {
  const res = await fetch(apiUrl("/api/tts/voices"));
  const raw = await res.text();
  let data: { voices?: InstalledTtsVoice[]; error?: string };
  try {
    data = JSON.parse(raw) as { voices?: InstalledTtsVoice[]; error?: string };
  } catch {
    if (res.status === 404) {
      return fetchInstalledTtsVoicesFromHealth();
    }
    throw new Error("TTS ses listesi alinamadi. API sunucusunu yeniden baslatin.");
  }
  if (!res.ok) throw new Error(data.error ?? "TTS ses listesi alinamadi");
  return data.voices ?? [];
}

async function fetchInstalledTtsVoicesFromHealth(): Promise<InstalledTtsVoice[]> {
  const res = await fetch(apiUrl("/api/health"));
  const raw = await res.text();
  try {
    const data = JSON.parse(raw) as { ttsVoices?: InstalledTtsVoice[]; error?: string };
    if (!res.ok) throw new Error(data.error ?? "API yanit vermiyor");
    if (Array.isArray(data.ttsVoices)) return data.ttsVoices;
    throw new Error(
      "API guncel degil. Terminalde Ctrl+C, ardindan npm run dev calistirin."
    );
  } catch (err) {
    if (err instanceof Error && err.message.includes("API guncel")) throw err;
    throw new Error("API sunucusunu yeniden baslatin (npm run dev).");
  }
}

export async function fetchTtsBlob(
  text: string,
  language: string,
  gender: TtsVoiceGender = "female",
  rate = 0
): Promise<Blob> {
  const res = await fetch(apiUrl("/api/tts"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language, gender, rate }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error ?? "Yerel TTS hatası");
  }
  return res.blob();
}

export type AudioPlaybackTarget = "headphone" | "exact";

/** headphone = fiziksel kulaklık; exact = verilen deviceId (sanal mic / CABLE Input). */
export async function playAudioToDevice(
  blob: Blob,
  deviceId?: string,
  target: AudioPlaybackTarget = "headphone"
): Promise<void> {
  let sinkId: string | undefined;
  if (target === "exact") {
    if (!deviceId) {
      throw new Error("Sanal mikrofon (CABLE Input) seçilmedi — Ses cihazlarından ayarlayın.");
    }
    sinkId = deviceId;
  } else {
    sinkId = await resolvePhysicalOutputDevice(deviceId);
    if (!sinkId) {
      throw new Error(
        "Kulaklık seçilmedi. Ses cihazlarından fiziksel kulaklık/hoparlör seçin (CABLE değil)."
      );
    }
  }

  const url = URL.createObjectURL(blob);
  const audio = document.createElement("audio");
  audio.src = url;
  audio.autoplay = true;

  const el = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof el.setSinkId !== "function") {
    URL.revokeObjectURL(url);
    throw new Error("Tarayıcı kulaklık seçimini desteklemiyor (Chrome/Edge kullanın).");
  }
  try {
    await el.setSinkId(sinkId);
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("Çevrilmiş ses kulaklığa yönlendirilemedi. Ses cihazlarından kulaklık seçin.");
  }

  await new Promise<void>((resolve, reject) => {
    audio.onended = () => {
      URL.revokeObjectURL(url);
      audio.remove();
      resolve();
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      audio.remove();
      reject(new Error("Ses oynatılamadı"));
    };
    audio.play().catch(reject);
  });
}

export async function resampleTo16kMono(audioBuffer: AudioBuffer): Promise<Float32Array> {
  const targetRate = 16000;
  const offline = new OfflineAudioContext(1, Math.ceil(audioBuffer.duration * targetRate), targetRate);
  const source = offline.createBufferSource();
  const mono = offline.createBuffer(1, audioBuffer.length, audioBuffer.sampleRate);

  if (audioBuffer.numberOfChannels === 1) {
    mono.copyToChannel(audioBuffer.getChannelData(0), 0);
  } else {
    const left = audioBuffer.getChannelData(0);
    const right = audioBuffer.getChannelData(1);
    const mixed = mono.getChannelData(0);
    for (let i = 0; i < mixed.length; i++) {
      mixed[i] = (left[i] + right[i]) / 2;
    }
  }

  source.buffer = mono;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

export async function blobToAudioBuffer(blob: Blob): Promise<AudioBuffer | null> {
  if (blob.size < 128) return null;

  const ctx = new AudioContext();
  try {
    const arrayBuffer = await blob.arrayBuffer();
    return await ctx.decodeAudioData(arrayBuffer);
  } catch {
    // MediaRecorder timeslice parçaları geçersiz WebM olabilir — sessizce atla
    return null;
  } finally {
    await ctx.close();
  }
}

export interface IntervalRecorderHandle {
  stop: () => void;
}

export interface PttRecorderHandle {
  startUtterance: () => void;
  stopUtterance: () => Promise<void>;
  stop: () => void;
}

function pickRecorderMimeType(): string {
  return MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
    ? "audio/webm;codecs=opus"
    : "audio/webm";
}

/** PTT: Space basılıyken kaydet, bırakınca tam cümleyi işle. */
export function startPttRecorder(
  stream: MediaStream,
  onUtterance: (blob: Blob) => void | Promise<void>
): PttRecorderHandle {
  let stopped = false;
  let recorder: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  const mimeType = pickRecorderMimeType();

  const startUtterance = () => {
    if (stopped || recorder?.state === "recording") return;
    chunks = [];
    recorder = new MediaRecorder(stream, { mimeType });
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };
    recorder.start();
  };

  const stopUtterance = () =>
    new Promise<void>((resolve) => {
      if (stopped || !recorder || recorder.state !== "recording") {
        resolve();
        return;
      }

      recorder.onstop = () => {
        if (chunks.length > 0) {
          const blob = new Blob(chunks, { type: mimeType });
          void Promise.resolve(onUtterance(blob)).finally(resolve);
        } else {
          resolve();
        }
        recorder = null;
      };
      recorder.stop();
    });

  return {
    startUtterance,
    stopUtterance,
    stop: () => {
      stopped = true;
      if (recorder?.state === "recording") recorder.stop();
      recorder = null;
    },
  };
}

/** Tam WebM dosyası üretir (timeslice parçaları decodeAudioData ile bozulur). */
export function startIntervalRecorder(
  stream: MediaStream,
  intervalMs: number,
  onChunk: (blob: Blob) => void | Promise<void>
): IntervalRecorderHandle {
  let stopped = false;
  let recorder: MediaRecorder | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const mimeType = pickRecorderMimeType();

  const beginCycle = () => {
    if (stopped) return;

    const chunks: Blob[] = [];
    recorder = new MediaRecorder(stream, { mimeType });

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    recorder.onstop = () => {
      if (stopped) return;

      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: mimeType });
        void Promise.resolve(onChunk(blob));
      }

      beginCycle();
    };

    recorder.start();
    timer = setTimeout(() => {
      if (recorder?.state === "recording") recorder.stop();
    }, intervalMs);
  };

  beginCycle();

  return {
    stop: () => {
      stopped = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (recorder?.state === "recording") recorder.stop();
      recorder = null;
    },
  };
}
