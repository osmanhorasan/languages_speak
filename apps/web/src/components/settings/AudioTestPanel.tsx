import { useCallback, useRef, useState } from "react";
import { useAppStore } from "@/store/appStore";
import { checkApiServer } from "@/lib/apiClient";
import { captureFromLoopbackDevice, captureMicrophone } from "@/lib/realtimeTranslation";
import { measureInputLevel } from "@/lib/audio/vadCapture";
import { fetchTtsBlob, playAudioToDevice } from "@/lib/free/localApi";
import { fetchSherpaStatus } from "@/lib/stt/sherpaApi";
import { findCableOutputDeviceId } from "@/lib/deviceAutoSelect";

type TestStatus = "idle" | "running" | "pass" | "fail";

interface TestResult {
  status: TestStatus;
  message: string;
}

function statusLabel(status: TestStatus): string {
  if (status === "running") return "● Test ediliyor…";
  if (status === "pass") return "● OK";
  if (status === "fail") return "● Sorun";
  return "● Beklemede";
}

function statusClass(status: TestStatus): string {
  if (status === "pass") return "test-pass";
  if (status === "fail") return "test-fail";
  if (status === "running") return "test-running";
  return "test-idle";
}

export function AudioTestPanel() {
  const sessionActive = useAppStore((s) => s.sessionActive);
  const microphoneDeviceId = useAppStore((s) => s.microphoneDeviceId);
  const loopbackDeviceId = useAppStore((s) => s.loopbackDeviceId);
  const headphoneDeviceId = useAppStore((s) => s.headphoneDeviceId);
  const virtualMicDeviceId = useAppStore((s) => s.virtualMicDeviceId);
  const incomingLang = useAppStore((s) => s.incomingLang);
  const outgoingLang = useAppStore((s) => s.outgoingLang);
  const ttsVoiceGender = useAppStore((s) => s.ttsVoiceGender);

  const [results, setResults] = useState<Record<string, TestResult>>({});
  const [micLevel, setMicLevel] = useState(0);
  const [loopLevel, setLoopLevel] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const runningRef = useRef(false);

  const setResult = (id: string, status: TestStatus, message: string) => {
    setResults((prev) => ({ ...prev, [id]: { status, message } }));
  };

  const runAll = useCallback(async () => {
    if (sessionActive || runningRef.current) return;
    runningRef.current = true;
    setIsRunning(true);

    try {
      setResult("api", "running", "API kontrol ediliyor…");
      await checkApiServer();
      setResult("api", "pass", "API hazır (Sherpa streaming STT)");

      setResult("mic", "running", "Mikrofon dinleniyor (2 sn) — konuşun…");
      const micStream = await captureMicrophone(microphoneDeviceId || undefined);
      const micStats = await measureInputLevel(micStream, 2000, setMicLevel);
      if (micStats.peakRms < 0.008) {
        setResult(
          "mic",
          "fail",
          "Ses algılanmadı. Mikrofon seçimini ve Windows gizlilik izinlerini kontrol edin."
        );
      } else {
        setResult("mic", "pass", `Mikrofon OK (peak ${(micStats.peakRms * 100).toFixed(1)}%)`);
      }

      setResult("loop", "running", "CABLE Output dinleniyor (3 sn) — WhatsApp/CABLE'e ses gönderin…");
      let loopDeviceId = loopbackDeviceId;
      if (!loopDeviceId) {
        loopDeviceId = (await findCableOutputDeviceId()) ?? "";
      }
      if (!loopDeviceId) {
        setResult("loop", "fail", "CABLE Output bulunamadı — VB-Cable kurun.");
      } else {
        const loopStream = await captureFromLoopbackDevice(loopDeviceId);
        const loopStats = await measureInputLevel(loopStream, 3000, setLoopLevel);
        if (loopStats.peakRms < 0.006) {
          setResult(
            "loop",
            "fail",
            "CABLE'den ses gelmedi. WhatsApp hoparlör = CABLE Input olmalı."
          );
        } else {
          setResult("loop", "pass", `Gelen hat OK (peak ${(loopStats.peakRms * 100).toFixed(1)}%)`);
        }
      }

      setResult("hp", "running", "Kulaklığa test sesi gönderiliyor…");
      try {
        const blob = await fetchTtsBlob("Kulaklık testi başarılı.", incomingLang, ttsVoiceGender);
        await playAudioToDevice(blob, headphoneDeviceId || undefined, "headphone");
        setResult("hp", "pass", "Kulaklık TTS çalındı — duydunuz mu?");
      } catch (e) {
        setResult("hp", "fail", String(e));
      }

      setResult("vm", "running", "Sanal mikrofona test sesi gönderiliyor…");
      try {
        const blob = await fetchTtsBlob("Virtual microphone test.", outgoingLang, ttsVoiceGender);
        await playAudioToDevice(blob, virtualMicDeviceId || undefined, "exact");
        setResult(
          "vm",
          "pass",
          "CABLE Input'a ses gönderildi — WhatsApp mikrofonunda duyulmalı."
        );
      } catch (e) {
        setResult("vm", "fail", String(e));
      }

      setResult("stt", "running", "Sherpa STT model durumu kontrol ediliyor…");
      try {
        const sherpa = await fetchSherpaStatus();
        if (!sherpa.ready) {
          const missing = sherpa.models.filter((m) => !m.installed).map((m) => m.lang.toUpperCase());
          setResult(
            "stt",
            "fail",
            `Eksik modeller: ${missing.join(", ")} — Dil ayarlarından indirin.`
          );
        } else {
          setResult(
            "stt",
            "pass",
            `Sherpa STT hazır (${sherpa.provider}, ${sherpa.threads} thread)`
          );
        }
      } catch (e) {
        setResult("stt", "fail", String(e));
      }
    } catch (e) {
      setResult("api", "fail", String(e));
    } finally {
      runningRef.current = false;
      setIsRunning(false);
      setMicLevel(0);
      setLoopLevel(0);
    }
  }, [
    sessionActive,
    microphoneDeviceId,
    loopbackDeviceId,
    headphoneDeviceId,
    virtualMicDeviceId,
    incomingLang,
    outgoingLang,
    ttsVoiceGender,
  ]);

  const tests = [
    { id: "api", title: "API sunucusu", hint: "npm run dev çalışıyor olmalı" },
    { id: "mic", title: "Mikrofonunuz", hint: "Konuşunca yeşil bar yükselmeli" },
    { id: "loop", title: "Gelen ses (CABLE Output)", hint: "WhatsApp → CABLE Input" },
    { id: "hp", title: "Kulaklık (çevrilmiş ses)", hint: "TTS test cümlesi" },
    { id: "vm", title: "Sanal mikrofon (CABLE Input)", hint: "Giden çeviri sesi" },
    { id: "stt", title: "Sherpa STT modelleri", hint: "EN + TR kurulu olmalı" },
  ];

  return (
    <section className="panel audio-test-panel">
      <div className="audio-test-header">
        <div>
          <h2>Ses yolu testi</h2>
          <p className="hint">Kurulumu doğrulayın — oturum kapalıyken çalıştırın.</p>
        </div>
        <button
          type="button"
          className="btn-primary"
          disabled={sessionActive || isRunning}
          onClick={() => void runAll()}
        >
          Tüm testleri çalıştır
        </button>
      </div>

      <div className="test-grid">
        {tests.map((t) => {
          const r = results[t.id] ?? { status: "idle" as TestStatus, message: t.hint };
          return (
            <div key={t.id} className={`test-card ${statusClass(r.status)}`}>
              <div className="test-card__head">
                <strong>{t.title}</strong>
                <span className={`test-badge ${statusClass(r.status)}`}>{statusLabel(r.status)}</span>
              </div>
              <p>{r.message}</p>
              {t.id === "mic" && (results.mic?.status === "running" || micLevel > 0) && (
                <LevelBar level={micLevel} />
              )}
              {t.id === "loop" && (results.loop?.status === "running" || loopLevel > 0) && (
                <LevelBar level={loopLevel} />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function LevelBar({ level }: { level: number }) {
  const pct = Math.min(100, level * 800);
  return (
    <div className="level-bar">
      <div className="level-bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}
