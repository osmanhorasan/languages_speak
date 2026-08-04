import { isSherpaTtsAvailable } from "./sherpaTts.js";
import { listTtsVoices } from "./sherpaTtsModels.js";
import { isWhisperAvailable, getWhisperDevice } from "./whisperStt.js";
import { isNllbAvailable } from "./nllbTranslate.js";
import { getSherpaStatus } from "./sherpaModels.js";
import { getGpuInfo } from "./gpuBackend.js";

export async function getEngineStatus() {
  const sherpaVoices = listTtsVoices();
  return {
    tts: {
      edge: { onlinePreferred: true, label: "Edge neural (online)" },
      sherpa: {
        ready: sherpaVoices.some((v) => v.installed),
        voices: sherpaVoices.map((v) => ({ id: v.id, installed: v.installed })),
        enFemale: isSherpaTtsAvailable("en", "female"),
        trFemale: isSherpaTtsAvailable("tr", "female"),
      },
    },
    stt: {
      sherpa: getSherpaStatus(),
      whisper: {
        available: isWhisperAvailable(),
        device: getWhisperDevice(),
        model: "large-v3-turbo",
      },
    },
    translate: {
      google: { onlinePreferred: true },
      nllb: { available: isNllbAvailable() },
      marian: { fallback: true },
    },
    gpu: getGpuInfo(),
  };
}
