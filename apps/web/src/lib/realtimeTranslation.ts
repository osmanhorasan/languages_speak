import { OPENAI_OUTPUT_LANGUAGES, type EngineMode, type IncomingCaptureMode } from "./constants";
import { findCableOutputDeviceId } from "./deviceAutoSelect";

export interface RealtimeSessionOptions {
  targetLanguage: string;
  pipeline: "incoming" | "outgoing";
  audioStream: MediaStream;
  outputDeviceId?: string;
  muteTranslatedAudio?: boolean;
  onSourceDelta?: (delta: string) => void;
  onTranslatedDelta?: (delta: string) => void;
  onError?: (error: string) => void;
}

export interface RealtimeSessionHandle {
  stop: () => void;
  setMuted: (muted: boolean) => void;
  getAudioElement: () => HTMLAudioElement | null;
}

async function fetchClientSecret(targetLanguage: string, pipeline: "incoming" | "outgoing") {
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ targetLanguage, pipeline }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error?.message ?? data.error ?? "Oturum oluşturulamadı");
  }
  return data as {
    client_secret: { value: string };
    usesTranscriptFallback?: boolean;
    effectiveOutputLanguage?: string;
  };
}

async function routeAudioToDevice(
  audio: HTMLAudioElement,
  deviceId?: string
): Promise<void> {
  if (!deviceId) return;
  const el = audio as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
  if (typeof el.setSinkId === "function") {
    await el.setSinkId(deviceId);
  }
}

export async function createRealtimeTranslationSession(
  options: RealtimeSessionOptions
): Promise<RealtimeSessionHandle> {
  const {
    targetLanguage,
    pipeline,
    audioStream,
    outputDeviceId,
    muteTranslatedAudio = false,
    onSourceDelta,
    onTranslatedDelta,
    onError,
  } = options;

  const session = await fetchClientSecret(targetLanguage, pipeline);
  const usesFallback =
    session.usesTranscriptFallback ?? !OPENAI_OUTPUT_LANGUAGES.has(targetLanguage);

  const pc = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }],
  });

  const events = pc.createDataChannel("oai-events");
  let muted = muteTranslatedAudio;

  const audioEl = document.createElement("audio");
  audioEl.autoplay = true;
  audioEl.volume = muted ? 0 : 1;
  document.body.appendChild(audioEl);

  for (const track of audioStream.getAudioTracks()) {
    pc.addTrack(track, audioStream);
  }

  pc.ontrack = async ({ streams }) => {
    audioEl.srcObject = streams[0] ?? null;
    try {
      await routeAudioToDevice(audioEl, outputDeviceId);
    } catch (e) {
      onError?.(`Ses cihazına yönlendirme hatası: ${e}`);
    }
  };

  events.onmessage = ({ data }) => {
    try {
      const event = JSON.parse(data as string) as { type: string; delta?: string };

      if (event.type === "session.input_transcript.delta" && event.delta) {
        onSourceDelta?.(event.delta);
      }

      if (event.type === "session.output_transcript.delta" && event.delta) {
        onTranslatedDelta?.(event.delta);
      }

      if (event.type === "error") {
        onError?.(JSON.stringify(event));
      }
    } catch {
      /* ignore malformed events */
    }
  };

  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") {
      onError?.("WebRTC bağlantısı başarısız");
    }
  };

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  const sdpResponse = await fetch("https://api.openai.com/v1/realtime/translations/calls", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${session.client_secret.value}`,
      "Content-Type": "application/sdp",
    },
    body: offer.sdp,
  });

  if (!sdpResponse.ok) {
    const errText = await sdpResponse.text();
    throw new Error(errText || "SDP yanıtı alınamadı");
  }

  await pc.setRemoteDescription({
    type: "answer",
    sdp: await sdpResponse.text(),
  });

  void usesFallback;

  return {
    stop: () => {
      pc.close();
      audioStream.getTracks().forEach((t) => t.stop());
      audioEl.pause();
      audioEl.remove();
    },
    setMuted: (m) => {
      muted = m;
      audioEl.volume = m ? 0 : 1;
    },
    getAudioElement: () => audioEl,
  };
}

export async function translateText(
  text: string,
  targetLanguage: string,
  engine: EngineMode = "openai"
): Promise<string> {
  const res = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, targetLanguage, engine }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error?.message ?? data.error ?? "Çeviri hatası");
  return data.translated ?? "";
}

export async function speakText(text: string, lang: string): Promise<void> {
  if (!text.trim() || !("speechSynthesis" in window)) return;

  return new Promise((resolve) => {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === "tr" ? "tr-TR" : lang === "en" ? "en-US" : lang;
    utter.rate = 1;
    utter.onend = () => resolve();
    utter.onerror = () => resolve();
    window.speechSynthesis.speak(utter);
  });
}

export async function captureFromLoopbackDevice(deviceId?: string): Promise<MediaStream> {
  const audio: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  };
  if (deviceId) {
    audio.deviceId = { exact: deviceId };
  }

  return navigator.mediaDevices.getUserMedia({ audio, video: false });
}

export async function captureIncomingAudio(
  mode: IncomingCaptureMode,
  loopbackDeviceId?: string
): Promise<MediaStream> {
  if (mode === "cable") {
    const deviceId = loopbackDeviceId || (await findCableOutputDeviceId());
    if (!deviceId) {
      throw new Error(
        "CABLE Output bulunamadı. VB-Cable kurun; WhatsApp hoparlörünü CABLE Input yapın."
      );
    }
    return captureFromLoopbackDevice(deviceId);
  }
  return captureSystemAudio();
}

export async function captureSystemAudio(): Promise<MediaStream> {
  const audioConstraints: MediaTrackConstraints & { suppressLocalAudioPlayback?: boolean } = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  };

  const stream = await navigator.mediaDevices.getDisplayMedia({
    video: true,
    audio: audioConstraints,
  });

  if (!stream.getAudioTracks().length) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error(
      "Sistem sesi yakalanamadı. 'Tüm ekran' seçin ve 'Sistem sesini paylaş' kutusunu işaretleyin — veya WhatsApp PC için VB-Cable modunu kullanın."
    );
  }

  stream.getVideoTracks().forEach((t) => t.stop());
  return new MediaStream(stream.getAudioTracks());
}

export async function captureMicrophone(deviceId?: string): Promise<MediaStream> {
  const audio: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: true,
  };
  if (deviceId) {
    audio.deviceId = { exact: deviceId };
  }

  return navigator.mediaDevices.getUserMedia({ audio, video: false });
}

export async function listAudioOutputDevices(): Promise<MediaDeviceInfo[]> {
  await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === "audiooutput");
}

export async function listAudioInputDevices(): Promise<MediaDeviceInfo[]> {
  await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => undefined);
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === "audioinput");
}
