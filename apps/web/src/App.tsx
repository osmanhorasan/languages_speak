import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import type { NavSection } from "@/components/layout/Sidebar";
import { SetupWizard } from "@/components/SetupWizard";
import { SessionControls } from "@/components/SessionControls";
import { UsageGuide } from "@/components/UsageGuide";
import { EngineSelector } from "@/components/settings/EngineSelector";
import { LanguageSelector } from "@/components/settings/LanguageSelector";
import { LanguageDirectionHint } from "@/components/settings/LanguageDirectionHint";
import { SherpaModelPanel } from "@/components/settings/SherpaModelPanel";
import { SpeechQualitySelector } from "@/components/settings/SpeechQualitySelector";
import { AudioSettings } from "@/components/settings/AudioSettings";
import { AudioTestPanel } from "@/components/settings/AudioTestPanel";
import { InstallPanel } from "@/components/wizard/InstallPanel";
import { SessionManager } from "@/lib/sessionManager";
import { checkApiServer } from "@/lib/apiClient";
import { unlockAudioContext } from "@/lib/audio/audioUnlock";
import { resolvePhysicalOutputDevice } from "@/lib/deviceAutoSelect";
import {
  INCOMING_MUTE_AFTER_OUTGOING_MS,
  shouldBlockIncomingCapture,
  shouldPauseOutgoingMic,
} from "@/lib/audio/incomingGuard";
import { useAppStore } from "@/store/appStore";

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>("session");

  const setupComplete = useAppStore((s) => s.setupComplete);
  const setSetupComplete = useAppStore((s) => s.setSetupComplete);
  const sessionActive = useAppStore((s) => s.sessionActive);
  const setSessionActive = useAppStore((s) => s.setSessionActive);
  const tickSession = useAppStore((s) => s.tickSession);
  const engine = useAppStore((s) => s.engine);
  const incomingLang = useAppStore((s) => s.incomingLang);
  const outgoingLang = useAppStore((s) => s.outgoingLang);
  const ttsVoiceGender = useAppStore((s) => s.ttsVoiceGender);
  const outgoingVoiceGender = useAppStore((s) => s.outgoingVoiceGender);
  const incomingVoiceGender = useAppStore((s) => s.incomingVoiceGender);
  const speechQuality = useAppStore((s) => s.speechQuality);
  const headphoneDeviceId = useAppStore((s) => s.headphoneDeviceId);
  const virtualMicDeviceId = useAppStore((s) => s.virtualMicDeviceId);
  const microphoneDeviceId = useAppStore((s) => s.microphoneDeviceId);
  const incomingCaptureMode = useAppStore((s) => s.incomingCaptureMode);
  const loopbackDeviceId = useAppStore((s) => s.loopbackDeviceId);
  const pushToTalk = useAppStore((s) => s.pushToTalk);
  const isSpeaking = useAppStore((s) => s.isSpeaking);
  const setIsSpeaking = useAppStore((s) => s.setIsSpeaking);
  const setIncomingStatus = useAppStore((s) => s.setIncomingStatus);
  const setOutgoingStatus = useAppStore((s) => s.setOutgoingStatus);
  const setMicInputLevel = useAppStore((s) => s.setMicInputLevel);
  const setIncomingInputLevel = useAppStore((s) => s.setIncomingInputLevel);
  const addSubtitle = useAppStore((s) => s.addSubtitle);
  const clearSubtitles = useAppStore((s) => s.clearSubtitles);
  const setIncomingActivity = useAppStore((s) => s.setIncomingActivity);
  const setOutgoingActivity = useAppStore((s) => s.setOutgoingActivity);
  const resetPipelineActivity = useAppStore((s) => s.resetPipelineActivity);
  const setPartialSubtitle = useAppStore((s) => s.setPartialSubtitle);
  const setSubtitleDrawerOpen = useAppStore((s) => s.setSubtitleDrawerOpen);

  const managerRef = useRef<SessionManager | null>(null);
  const isSpeakingRef = useRef(isSpeaking);
  const incomingMuteUntilRef = useRef(0);

  useEffect(() => {
    isSpeakingRef.current = isSpeaking;
    managerRef.current?.updatePushToTalk(isSpeaking);
  }, [isSpeaking]);

  useEffect(() => {
    if (!sessionActive) return;
    const id = setInterval(tickSession, 1000);
    return () => clearInterval(id);
  }, [sessionActive, tickSession]);

  useEffect(() => {
    if (!pushToTalk) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!sessionActive) return;
      if (e.code === "Space" && !e.repeat) {
        e.preventDefault();
        setIsSpeaking(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setIsSpeaking(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [sessionActive, setIsSpeaking, pushToTalk]);

  const handleStart = useCallback(async () => {
    clearSubtitles();
    resetPipelineActivity();
    setSubtitleDrawerOpen(false);
    setMicInputLevel(0);
    setIncomingInputLevel(0);
    await unlockAudioContext();

    const resolvedHeadphone = await resolvePhysicalOutputDevice(headphoneDeviceId || undefined);
    if (!resolvedHeadphone) {
      setIncomingStatus("error", "Kulaklık seçilmedi — Ses cihazlarından fiziksel kulaklık seçin.");
      setOutgoingStatus("error", "Kulaklık seçilmedi");
      setActiveSection("audio");
      return;
    }
    if (resolvedHeadphone !== headphoneDeviceId) {
      useAppStore.getState().setHeadphoneDeviceId(resolvedHeadphone);
    }

    setSessionActive(true);
    setIncomingStatus("starting");
    setOutgoingStatus("starting");
    setActiveSection("session");

    const manager = new SessionManager({
      engine,
      incomingLanguage: incomingLang,
      outgoingLanguage: outgoingLang,
      ttsVoiceGender,
      outgoingVoiceGender,
      incomingVoiceGender,
      speechQuality,
      headphoneDeviceId: resolvedHeadphone,
      virtualMicDeviceId: virtualMicDeviceId || undefined,
      microphoneDeviceId: microphoneDeviceId || undefined,
      incomingCaptureMode,
      loopbackDeviceId: loopbackDeviceId || undefined,
      pushToTalk,
      isSpeaking: () => isSpeakingRef.current,
      shouldPauseIncoming: () =>
        shouldBlockIncomingCapture({
          pushToTalk,
          isSpeaking: isSpeakingRef.current,
          outgoing: useAppStore.getState().outgoingActivity,
          muteUntilMs: incomingMuteUntilRef.current,
        }),
      shouldPauseOutgoingMic: () =>
        shouldPauseOutgoingMic(useAppStore.getState().outgoingActivity),
      onIncomingSubtitle: (source, translated) => addSubtitle(source, translated, "incoming"),
      onOutgoingSubtitle: (source, translated) => addSubtitle(source, translated, "outgoing"),
      onIncomingPartialSubtitle: (source, translated) =>
        setPartialSubtitle("incoming", source, translated),
      onOutgoingPartialSubtitle: (source, translated) =>
        setPartialSubtitle("outgoing", source, translated),
      onIncomingTiming: (timing) => setIncomingActivity({ timing }),
      onOutgoingTiming: (timing) => setOutgoingActivity({ timing }),
      onIncomingStatus: (msg) => setIncomingActivity({ statusMessage: msg }),
      onOutgoingStatus: (msg) => setOutgoingActivity({ statusMessage: msg }),
      onIncomingStage: (stage, detail) =>
        setIncomingActivity({ stage, detail: detail ?? null }),
      onOutgoingStage: (stage, detail) => {
        if (stage === "done") {
          incomingMuteUntilRef.current = Date.now() + INCOMING_MUTE_AFTER_OUTGOING_MS;
        }
        setOutgoingActivity({ stage, detail: detail ?? null });
      },
      onIncomingQueueDepth: (queueDepth, processing) =>
        setIncomingActivity({ queueDepth, processing }),
      onOutgoingQueueDepth: (queueDepth, processing) =>
        setOutgoingActivity({ queueDepth, processing }),
      onIncomingError: (err) => setIncomingStatus("error", err),
      onOutgoingError: (err) => setOutgoingStatus("error", err),
      onMicLevel: setMicInputLevel,
      onIncomingLevel: setIncomingInputLevel,
    });

    managerRef.current = manager;

    try {
      await checkApiServer();
      await manager.start();
      setIncomingStatus("running");
      setOutgoingStatus("running");
    } catch (err) {
      setIncomingStatus("error", String(err));
      setOutgoingStatus("error", String(err));
      setSessionActive(false);
      manager.stop();
      managerRef.current = null;
    }
  }, [
    addSubtitle,
    clearSubtitles,
    resetPipelineActivity,
    setSubtitleDrawerOpen,
    setIncomingActivity,
    setOutgoingActivity,
    headphoneDeviceId,
    engine,
    incomingLang,
    outgoingLang,
    ttsVoiceGender,
    outgoingVoiceGender,
    incomingVoiceGender,
    pushToTalk,
    setIncomingStatus,
    setOutgoingStatus,
    setSessionActive,
    setMicInputLevel,
    setIncomingInputLevel,
    virtualMicDeviceId,
    microphoneDeviceId,
    incomingCaptureMode,
    setPartialSubtitle,
    speechQuality,
  ]);

  const handleStop = useCallback(() => {
    managerRef.current?.stop();
    managerRef.current = null;
    setSessionActive(false);
    setIncomingStatus("idle");
    setOutgoingStatus("idle");
    resetPipelineActivity();
    setSubtitleDrawerOpen(false);
    incomingMuteUntilRef.current = 0;
    setIsSpeaking(false);
    setMicInputLevel(0);
    setIncomingInputLevel(0);
  }, [
    resetPipelineActivity,
    setSubtitleDrawerOpen,
    setIncomingStatus,
    setIsSpeaking,
    setOutgoingStatus,
    setSessionActive,
    setMicInputLevel,
    setIncomingInputLevel,
  ]);

  if (!setupComplete) {
    return (
      <div className="setup-screen">
        <header className="setup-screen__header">
          <div className="sidebar__brand">
            <span className="sidebar__logo">LS</span>
            <div>
              <strong>Languages Speak</strong>
              <small>İlk kurulum</small>
            </div>
          </div>
        </header>
        <div className="setup-screen__body">
          <SetupWizard onComplete={() => setSetupComplete(true)} />
        </div>
      </div>
    );
  }

  return (
    <>
      <AppShell
        activeSection={activeSection}
        onSectionChange={setActiveSection}
        sessionActive={sessionActive}
        onOpenSetupWizard={() => setSetupComplete(false)}
      >
        {activeSection === "session" && (
          <SessionControls onStart={handleStart} onStop={handleStop} />
        )}

        {activeSection === "language" && (
          <div className="panel-stack">
            <section className="panel">
              <h2 className="panel__title">Motor</h2>
              <EngineSelector />
            </section>
            <section className="panel">
              <h2 className="panel__title">Diller</h2>
              <LanguageSelector />
              <LanguageDirectionHint />
            </section>
            {engine === "free" && (
              <>
                <section className="panel">
                  <h2 className="panel__title">Ses algılama</h2>
                  <SpeechQualitySelector />
                </section>
                <section className="panel">
                  <h2 className="panel__title">Sherpa STT</h2>
                  <SherpaModelPanel disabled={sessionActive} />
                </section>
              </>
            )}
          </div>
        )}

        {activeSection === "audio" && (
          <section className="panel">
            <p className="panel__lead">
              Oturum kapalıyken cihazları değiştirebilirsiniz. VB-Cable kurulu değilse Kurulum
              bölümünden yükleyin.
            </p>
            <AudioSettings showAutoHint disabled={sessionActive} />
          </section>
        )}

        {activeSection === "setup" && (
          <div className="panel-stack">
            <section className="panel">
              <h2 className="panel__title">Sistem kurulumu</h2>
              <p className="panel__lead">
                VB-Cable, bağımlılıklar, production build ve Sherpa STT modelleri.
              </p>
              <InstallPanel />
            </section>
            <AudioTestPanel />
          </div>
        )}

        {activeSection === "guide" && <UsageGuide />}
      </AppShell>
    </>
  );
}
