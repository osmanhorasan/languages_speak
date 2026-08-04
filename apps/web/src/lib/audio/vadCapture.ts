import { computeRms, concatFloat32, resampleFloat32 } from "./resample";
import { ensureAudioContextRunning } from "./audioUnlock";

export interface VadCaptureOptions {
  onUtterance: (samples: Float32Array, durationSec: number) => void | Promise<void>;
  onLevel?: (rms: number) => void;
  /** Konuşma başladığında (streaming STT oturumu). */
  onSpeechStart?: () => void;
  /** Konuşma sırasında 16 kHz PCM kareleri (~256 ms). */
  onPcmFrame?: (samples: Float32Array) => void;
  /** Konuşma algılama eşiği (RMS). */
  speechThreshold?: number;
  /** Sessizlik süresi — konuşma biter (ms). */
  silenceMs?: number;
  /** Minimum konuşma süresi (ms). */
  minSpeechMs?: number;
  /** Maksimum tek parça (ms). */
  maxSpeechMs?: number;
  /** Utterance sonrası yeni tetikleme bekleme (ms). */
  refractoryMs?: number;
  /** Konuşma başlamak için üst üste yüksek kare sayısı. */
  startFramesRequired?: number;
  /** Peak RMS'e göre konuşma bitiş oranı (düşük = daha erken kes). */
  speechEndRatio?: number;
  /** false = yalnızca gerçek sessizlikte kes (CABLE/kelime arası dip). */
  endOnRelativeDip?: boolean;
  /** maxSpeechMs dolunca hâlâ ses varsa yeni parçaya kesintisiz geç. */
  continuousRoll?: boolean;
  /** İşlem devam ederken yeni utterance gönderme. */
  isPaused?: () => boolean;
  /** Sessizlikteki gürültü tabanını öğrenip eşiği ortama göre uyarlar (sürekli mod). */
  adaptiveNoiseFloor?: boolean;
  /** Uyarlanabilir eşik = max(speechThreshold, noiseFloor * çarpan). Varsayılan 3.5. */
  noiseFloorMultiplier?: number;
}

export interface VadCaptureHandle {
  stop: () => void;
  /** Konuşma devam ederken biriken sesi hemen işle (CABLE sürekli ses). */
  flush: () => void;
}

export interface CableSegmentCaptureOptions {
  onUtterance: (samples: Float32Array, durationSec: number) => void | Promise<void>;
  onLevel?: (rms: number) => void;
  onSpeechStart?: () => void;
  /** Sabit zaman penceresi (ms) — dolunca ses varsa STT'ye gönderilir. */
  chunkMs?: number;
  /** Bu RMS üstü kareler konuşma aktivitesi sayılır (VAD eşiğinden çok düşük). */
  activityRms?: number;
  minSpeechMs?: number;
  isPaused?: () => boolean;
}

export interface CableSegmentCaptureHandle {
  stop: () => void;
}

export interface PttPcmCaptureHandle {
  stop: () => void;
  startUtterance: () => void;
  stopUtterance: () => void;
}

function createPcmTap(stream: MediaStream, onBuffer: (data: Float32Array, sampleRate: number) => void) {
  const ctx = new AudioContext();
  void ensureAudioContextRunning(ctx);
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const mute = ctx.createGain();
  mute.gain.value = 0;

  source.connect(processor);
  processor.connect(mute);
  mute.connect(ctx.destination);

  processor.onaudioprocess = (event) => {
    if (ctx.state === "suspended") {
      void ensureAudioContextRunning(ctx);
      return;
    }
    const input = event.inputBuffer.getChannelData(0);
    onBuffer(new Float32Array(input), ctx.sampleRate);
  };

  return {
    stop: () => {
      processor.disconnect();
      source.disconnect();
      mute.disconnect();
      void ctx.close();
    },
    sampleRate: ctx.sampleRate,
  };
}

/** Konuşma bitince otomatik utterance — gelen hat için (WebM yok, daha düşük gecikme). */
export function startVadCapture(
  stream: MediaStream,
  options: VadCaptureOptions
): VadCaptureHandle {
  const baseThreshold = options.speechThreshold ?? 0.008;
  const adaptiveNoiseFloor = options.adaptiveNoiseFloor ?? false;
  const noiseFloorMultiplier = options.noiseFloorMultiplier ?? 3.5;
  const silenceMs = options.silenceMs ?? 450;
  const minSpeechMs = options.minSpeechMs ?? 320;
  const maxSpeechMs = options.maxSpeechMs ?? 12000;
  const refractoryMs = options.refractoryMs ?? 800;
  const startFramesRequired = options.startFramesRequired ?? 3;
  const speechEndRatio = options.speechEndRatio ?? 0.5;
  const endOnRelativeDip = options.endOnRelativeDip ?? true;

  let stopped = false;
  let speaking = false;
  let silenceFrames = 0;
  let speechMs = 0;
  let peakRms = 0;
  let aboveFrames = 0;
  let refractoryUntil = 0;
  let lastSampleRate = 48000;
  let noiseFloor = 0;
  const chunks: Float32Array[] = [];

  // Gürültü tabanı uyarlandığında: eşik = max(taban*3.5, baseThreshold). Konuşurken güncellenmez.
  function currentSpeechThreshold(): number {
    if (!adaptiveNoiseFloor) return baseThreshold;
    return Math.max(baseThreshold, noiseFloor * noiseFloorMultiplier);
  }

  function beginSpeaking(rms: number) {
    speaking = true;
    chunks.length = 0;
    speechMs = 0;
    silenceFrames = 0;
    peakRms = rms;
    options.onSpeechStart?.();
  }

  function finishUtterance(sampleRate: number, now = Date.now()) {
    if (!speaking || chunks.length === 0) return;
    const snapshot = chunks.slice();
    void emitUtterance(snapshot, sampleRate);
    speaking = false;
    chunks.length = 0;
    speechMs = 0;
    silenceFrames = 0;
    peakRms = 0;
    aboveFrames = 0;
    refractoryUntil = now + refractoryMs;
  }

  const tap = createPcmTap(stream, (data, sampleRate) => {
    if (stopped || options.isPaused?.()) return;

    lastSampleRate = sampleRate;
    const rms = computeRms(data);
    options.onLevel?.(rms);

    const frameDurationMs = (data.length / sampleRate) * 1000;
    const now = Date.now();
    const speechThreshold = currentSpeechThreshold();
    const endThreshold = speechThreshold * 0.65;

    if (!speaking) {
      if (now < refractoryUntil) return;
      if (rms >= speechThreshold) {
        aboveFrames += 1;
        if (aboveFrames >= startFramesRequired) {
          beginSpeaking(rms);
        }
      } else {
        aboveFrames = 0;
        // Sessizlik kareleri ile gürültü tabanını yavaşça öğren.
        noiseFloor = noiseFloor === 0 ? rms : noiseFloor * 0.95 + rms * 0.05;
      }
      if (!speaking) return;
    }

    peakRms = Math.max(peakRms, rms);
    chunks.push(data);
    speechMs += frameDurationMs;
    options.onPcmFrame?.(resampleFloat32(data, sampleRate, 16000));

    const relativeEnd = endOnRelativeDip && rms < peakRms * speechEndRatio;
    const absoluteEnd = rms < endThreshold;
    if (relativeEnd || absoluteEnd) {
      silenceFrames += frameDurationMs;
    } else {
      silenceFrames = 0;
    }

    const hitMax = speechMs >= maxSpeechMs;
    if (silenceFrames >= silenceMs || hitMax) {
      finishUtterance(sampleRate, now);
    }
  });

  async function emitUtterance(bufs: Float32Array[], sampleRate: number) {
    if (bufs.length === 0) return;
    const raw = concatFloat32(bufs);
    const durationSec = raw.length / sampleRate;
    if (durationSec * 1000 < minSpeechMs) return;

    const samples = resampleFloat32(raw, sampleRate, 16000);
    await options.onUtterance(samples, durationSec);
  }

  return {
    flush: () => {
      if (stopped || !speaking) return;
      finishUtterance(lastSampleRate);
    },
    stop: () => {
      stopped = true;
      tap.stop();
    },
  };
}

/**
 * CABLE / loopback gelen hat — sessizlik beklemeden sabit aralıklarla parça gönderir.
 * Ses çubuğu yükseliyor ama klasik VAD tetiklenmiyorsa bu mod kullanılır.
 */
export function startCableSegmentCapture(
  stream: MediaStream,
  options: CableSegmentCaptureOptions
): CableSegmentCaptureHandle {
  const chunkMs = options.chunkMs ?? 2400;
  const activityRms = options.activityRms ?? 0.0018;
  const minSpeechMs = options.minSpeechMs ?? 80;

  let stopped = false;
  let windowMs = 0;
  let peakRms = 0;
  let hadActivity = false;
  const chunks: Float32Array[] = [];

  const tap = createPcmTap(stream, (data, sampleRate) => {
    const rms = computeRms(data);
    if (!stopped) options.onLevel?.(rms);
    if (stopped || options.isPaused?.()) return;

    const frameDurationMs = (data.length / sampleRate) * 1000;
    chunks.push(data);
    windowMs += frameDurationMs;
    peakRms = Math.max(peakRms, rms);
    if (rms >= activityRms) hadActivity = true;

    if (windowMs < chunkMs) return;

    const snapshot = chunks.slice();
    const snapPeak = peakRms;
    const snapHadActivity = hadActivity;
    chunks.length = 0;
    windowMs = 0;
    peakRms = 0;
    hadActivity = false;

    void (async () => {
      if (snapshot.length === 0) return;
      const raw = concatFloat32(snapshot);
      const durationSec = raw.length / sampleRate;
      if (durationSec * 1000 < minSpeechMs) return;

      let sumSq = 0;
      for (let i = 0; i < raw.length; i++) sumSq += raw[i] * raw[i];
      const bufRms = Math.sqrt(sumSq / raw.length);
      if (!snapHadActivity && snapPeak < activityRms && bufRms < activityRms * 1.15) return;

      options.onSpeechStart?.();
      const samples = resampleFloat32(raw, sampleRate, 16000);
      await options.onUtterance(samples, durationSec);
    })();
  });

  return {
    stop: () => {
      stopped = true;
      tap.stop();
    },
  };
}

/** PTT: Space basılıyken PCM topla, bırakınca hemen işle (WebM decode yok). */
export function startPttPcmCapture(
  stream: MediaStream,
  options: {
    onUtterance: (samples: Float32Array) => void | Promise<void>;
    onLevel?: (rms: number) => void;
    onSpeechStart?: () => void;
    onPcmFrame?: (samples: Float32Array) => void;
  }
): PttPcmCaptureHandle {
  let stopped = false;
  let recording = false;
  let sampleRate = 48000;
  const chunks: Float32Array[] = [];

  const ctx = new AudioContext();
  void ensureAudioContextRunning(ctx);
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  source.connect(processor);
  processor.connect(mute);
  mute.connect(ctx.destination);

  processor.onaudioprocess = (event) => {
    if (stopped) return;
    if (ctx.state === "suspended") {
      void ensureAudioContextRunning(ctx);
      return;
    }
    const data = event.inputBuffer.getChannelData(0);
    sampleRate = ctx.sampleRate;
    const rms = computeRms(data);
    options.onLevel?.(rms);
    if (recording) {
      chunks.push(new Float32Array(data));
      options.onPcmFrame?.(resampleFloat32(data, sampleRate, 16000));
    }
  };

  return {
    startUtterance: () => {
      if (stopped) return;
      chunks.length = 0;
      recording = true;
      options.onSpeechStart?.();
    },
    stopUtterance: () => {
      if (stopped || !recording) return;
      recording = false;
      if (chunks.length === 0) return;

      const raw = concatFloat32(chunks);
      if (raw.length / sampleRate < 0.25) return;

      const samples = resampleFloat32(raw, sampleRate, 16000);
      void Promise.resolve(options.onUtterance(samples));
      chunks.length = 0;
    },
    stop: () => {
      stopped = true;
      recording = false;
      processor.disconnect();
      source.disconnect();
      mute.disconnect();
      void ctx.close();
    },
  };
}

/** Belirli süre PCM kaydet → 16 kHz mono Float32Array. */
export function recordPcm16k(stream: MediaStream, durationMs: number): Promise<Float32Array> {
  const chunks: Float32Array[] = [];
  let sampleRate = 48000;

  return new Promise((resolve) => {
    const tap = createPcmTap(stream, (data, rate) => {
      sampleRate = rate;
      chunks.push(data);
    });

    setTimeout(() => {
      tap.stop();
      stream.getTracks().forEach((t) => t.stop());
      resolve(resampleFloat32(concatFloat32(chunks), sampleRate, 16000));
    }, durationMs);
  });
}

/** Ses testi: cihazdan RMS seviyesi ölç (süre sınırlı). */
export function measureInputLevel(
  stream: MediaStream,
  durationMs: number,
  onLevel: (rms: number) => void
): Promise<{ peakRms: number; avgRms: number }> {
  return new Promise((resolve) => {
    let peak = 0;
    let sum = 0;
    let count = 0;
    let tap: ReturnType<typeof createPcmTap> | null = null;

    const finish = () => {
      tap?.stop();
      resolve({
        peakRms: peak,
        avgRms: count > 0 ? sum / count : 0,
      });
    };

    tap = createPcmTap(stream, (data) => {
      const rms = computeRms(data);
      peak = Math.max(peak, rms);
      sum += rms;
      count++;
      onLevel(rms);
    });

    setTimeout(finish, durationMs);
  });
}
