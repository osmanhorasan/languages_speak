import { useEffect } from "react";
import { useAppStore } from "@/store/appStore";
import { listAudioInputDevices, listAudioOutputDevices } from "@/lib/realtimeTranslation";
import {
  autoSelectAudioDevices,
  filterHeadphoneOptions,
  filterLoopbackOptions,
  filterMicrophoneOptions,
  filterVirtualMicOptions,
  shouldAutoPickHeadphone,
  shouldAutoPickLoopback,
  shouldAutoPickMicrophone,
  shouldAutoPickVirtualMic,
} from "@/lib/deviceAutoSelect";

interface AudioSettingsProps {
  showAutoHint?: boolean;
  disabled?: boolean;
}

export function AudioSettings({ showAutoHint = true, disabled = false }: AudioSettingsProps) {
  const headphoneDeviceId = useAppStore((s) => s.headphoneDeviceId);
  const virtualMicDeviceId = useAppStore((s) => s.virtualMicDeviceId);
  const microphoneDeviceId = useAppStore((s) => s.microphoneDeviceId);
  const loopbackDeviceId = useAppStore((s) => s.loopbackDeviceId);
  const setHeadphoneDeviceId = useAppStore((s) => s.setHeadphoneDeviceId);
  const setVirtualMicDeviceId = useAppStore((s) => s.setVirtualMicDeviceId);
  const setMicrophoneDeviceId = useAppStore((s) => s.setMicrophoneDeviceId);
  const setLoopbackDeviceId = useAppStore((s) => s.setLoopbackDeviceId);
  const audioDevices = useAppStore((s) => s.audioDevices);
  const inputDevices = useAppStore((s) => s.inputDevices);
  const setAudioDevices = useAppStore((s) => s.setAudioDevices);
  const setInputDevices = useAppStore((s) => s.setInputDevices);

  useEffect(() => {
    void listAudioOutputDevices().then(setAudioDevices);
    void listAudioInputDevices().then(setInputDevices);
  }, [setAudioDevices, setInputDevices]);

  useEffect(() => {
    if (audioDevices.length === 0 && inputDevices.length === 0) return;

    const auto = autoSelectAudioDevices(audioDevices, inputDevices);

    if (shouldAutoPickHeadphone(headphoneDeviceId, audioDevices) && auto.headphoneDeviceId) {
      setHeadphoneDeviceId(auto.headphoneDeviceId);
    }
    if (shouldAutoPickMicrophone(microphoneDeviceId, inputDevices) && auto.microphoneDeviceId) {
      setMicrophoneDeviceId(auto.microphoneDeviceId);
    }
    if (shouldAutoPickVirtualMic(virtualMicDeviceId, audioDevices) && auto.virtualMicDeviceId) {
      setVirtualMicDeviceId(auto.virtualMicDeviceId);
    }
    if (shouldAutoPickLoopback(loopbackDeviceId, inputDevices) && auto.loopbackDeviceId) {
      setLoopbackDeviceId(auto.loopbackDeviceId);
    }
  }, [
    audioDevices,
    inputDevices,
    headphoneDeviceId,
    microphoneDeviceId,
    virtualMicDeviceId,
    loopbackDeviceId,
    setHeadphoneDeviceId,
    setMicrophoneDeviceId,
    setVirtualMicDeviceId,
    setLoopbackDeviceId,
  ]);

  const headphoneOptions = filterHeadphoneOptions(audioDevices);
  const microphoneOptions = filterMicrophoneOptions(inputDevices);
  const virtualMicOptions = filterVirtualMicOptions(audioDevices);
  const loopbackOptions = filterLoopbackOptions(inputDevices);

  return (
    <div className="device-select">
      {showAutoHint && (
        <p className="auto-hint">Uygun cihazlar otomatik seçildi — gerekirse değiştirin.</p>
      )}

      <label className="field">
        <span>Kulaklık — çevrilmiş ses duyarsınız (CABLE değil)</span>
        <select
          value={headphoneDeviceId}
          disabled={disabled}
          onChange={(e) => setHeadphoneDeviceId(e.target.value)}
        >
          {headphoneOptions.length === 0 && (
            <option value="">Fiziksel kulaklık bulunamadı</option>
          )}
          {headphoneOptions.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || d.deviceId}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Mikrofon — sizin konuşmanız</span>
        <select
          value={microphoneDeviceId}
          disabled={disabled}
          onChange={(e) => setMicrophoneDeviceId(e.target.value)}
        >
          <option value="">Varsayılan</option>
          {microphoneOptions.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || d.deviceId}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Sanal mikrofon — çevrilmiş ses WhatsApp&apos;a gider</span>
        <select
          value={virtualMicDeviceId}
          disabled={disabled}
          onChange={(e) => setVirtualMicDeviceId(e.target.value)}
        >
          {virtualMicOptions.length === 0 && (
            <option value="">CABLE Input bulunamadı — VB-Cable kurun</option>
          )}
          {virtualMicOptions.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || d.deviceId}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Gelen ses yakalama — karşı tarafın sesi</span>
        <select
          value={loopbackDeviceId}
          disabled={disabled}
          onChange={(e) => setLoopbackDeviceId(e.target.value)}
        >
          {loopbackOptions.length === 0 && (
            <option value="">CABLE Output bulunamadı</option>
          )}
          {loopbackOptions.map((d) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || d.deviceId}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
