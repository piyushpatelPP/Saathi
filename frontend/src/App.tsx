import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, X } from "lucide-react";
import { useSaathiSession } from "./hooks/useSaathiSession";
import { LanguageBridgeHeader } from "./components/LanguageBridgeHeader";
import { BriefingScreen } from "./components/BriefingScreen";
import { ActiveProxyScreen } from "./components/ActiveProxyScreen";
import { ApprovalSheet } from "./components/ApprovalSheet";
import { TakeawayScreen } from "./components/TakeawayScreen";
import { ModeSwitcher } from "./components/ModeSwitcher";
import { DigitalTaskScreen } from "./components/DigitalTaskScreen";
import { WelcomeLanguageModal } from "./components/WelcomeLanguageModal";
import { MyReportsDrawer } from "./components/MyReportsDrawer";
import { useLang } from "./contexts/LangContext";
import { appLangToBcp47, type AppLang } from "./i18n";
import type { AppMode } from "./types";

const BACKEND_HTTP_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : window.location.origin);

export function App() {
  const s = useSaathiSession();
  const { setAppLang, t } = useLang();
  const [appMode, setAppMode] = useState<AppMode>("talk");
  const [reportsOpen, setReportsOpen] = useState(false);
  const [reportsCount, setReportsCount] = useState(0);
  const [showWelcome, setShowWelcome] = useState<boolean>(() => {
    try {
      return !localStorage.getItem("saathi_lang");
    } catch {
      return false;
    }
  });

  const isBriefingPhase = s.status === "IDLE" || s.status === "BRIEFING" || s.status === "PARSING_BRIEF";
  const isTakeawayPhase = s.status === "TAKEAWAY_READY" && s.takeaway !== null;
  const isProxyPhase = !isBriefingPhase && !isTakeawayPhase;
  const phaseKey = isBriefingPhase ? "briefing" : isTakeawayPhase ? "takeaway" : "proxy";

  const syncLanguageChoice = useCallback(
    (lang: AppLang) => {
      s.abortAllTurns();
      setAppLang(lang);
      const bcp = appLangToBcp47(lang);
      s.setDigitalPreviewLang(bcp);
      if (isBriefingPhase || isTakeawayPhase) {
        const nextTarget =
          s.targetLang === bcp ? (bcp === "en-IN" ? "te-IN" : "en-IN") : s.targetLang;
        s.setLanguages(bcp, nextTarget);
      }
    },
    [isBriefingPhase, isTakeawayPhase, s, setAppLang]
  );

  const handleFullDemoReset = useCallback(async () => {
    s.abortAllTurns();
    s.dismissError();
    s.dismissMicWarning();
    setReportsOpen(false);
    setReportsCount(0);
    setAppMode("talk");
    setAppLang("en");
    try {
      localStorage.removeItem("saathi_lang");
      localStorage.removeItem("saathi_my_reports");
    } catch {
      // ignore
    }
    try {
      await fetch(`${BACKEND_HTTP_BASE}/api/grievances`, { method: "DELETE" });
    } catch {
      // ignore offline DB clear failure
    }
    s.resetSession();
    s.resetDigital();
    s.setLanguages("en-IN", "te-IN");
    s.setDigitalPreviewLang("te-IN");
    setReportsCount(0);
    setShowWelcome(true);
  }, [s, setAppLang]);

  // Sync saved language to backend sourceLang once connected
  useEffect(() => {
    if (!s.connected) return;
    try {
      const saved = localStorage.getItem("saathi_lang") as AppLang | null;
      if (saved && ["en", "hi", "te", "ta", "kn"].includes(saved)) {
        const bcp = appLangToBcp47(saved);
        if (s.digitalPreviewLang !== bcp) {
          s.setDigitalPreviewLang(bcp);
        }
        if (isBriefingPhase && s.sourceLang !== bcp) {
          const nextTarget =
            s.targetLang === bcp ? (bcp === "en-IN" ? "te-IN" : "en-IN") : s.targetLang;
          s.setLanguages(bcp, nextTarget);
        }
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.connected]);

  // Refresh My Reports count whenever a new receipt arrives or drawer closes
  useEffect(() => {
    let localCount = 0;
    try {
      const raw = localStorage.getItem("saathi_my_reports");
      if (raw) {
        const parsed = JSON.parse(raw) as unknown[];
        if (Array.isArray(parsed)) localCount = parsed.length;
      }
    } catch {
      // ignore
    }
    fetch(`${BACKEND_HTTP_BASE}/api/grievances`)
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        const remoteCount = Array.isArray(list) ? list.length : 0;
        setReportsCount(Math.max(remoteCount, localCount));
      })
      .catch(() => setReportsCount(localCount));
  }, [s.digitalReceipt]);

  const isListening =
    appMode === "digital"
      ? s.digitalStatus === "DIGITAL_LISTENING"
      : s.status === "LISTENING_TO_LOCAL";
  const isSpeakingOrBriefing =
    appMode === "digital"
      ? s.digitalStatus === "DIGITAL_SPEAKING"
      : s.status === "AGENT_SPEAKING" || s.status === "BRIEFING";
  const isThinking =
    appMode === "digital"
      ? s.digitalStatus === "DIGITAL_THINKING" || s.digitalStatus === "DIGITAL_PORTAL_FILLING"
      : s.status === "THINKING" || s.status === "PARSING_BRIEF" || s.status === "WRAPPING_UP";

  const isDigitalSuccess = appMode === "digital" && s.digitalStatus === "DIGITAL_RECEIPT_READY";

  const topAuraColor = isTakeawayPhase || isDigitalSuccess || isListening
    ? "rgba(16, 185, 129, 0.14)"
    : isThinking
      ? "rgba(217, 119, 6, 0.13)"
      : isSpeakingOrBriefing
        ? "rgba(224, 90, 43, 0.16)"
        : "rgba(224, 90, 43, 0.08)";

  return (
    <div className="min-h-dvh saathi-canvas relative flex flex-col overflow-x-clip">
      {/* Subtle reactive ambient aura */}
      <motion.div
        aria-hidden="true"
        animate={{ backgroundColor: topAuraColor }}
        transition={{ duration: 0.7, ease: "easeInOut" }}
        className="pointer-events-none fixed top-[-140px] left-1/2 -translate-x-1/2 w-[min(100vw,680px)] h-[340px] rounded-full blur-[110px] z-0"
      />

      <LanguageBridgeHeader
        sourceLang={s.sourceLang}
        targetLang={s.targetLang}
        onChangeLanguages={s.setLanguages}
        onSelectAppLanguage={syncLanguageChoice}
        connected={s.connected}
        latencyMs={s.latencyMs}
        providerName={s.providerMode}
        providerLabel={s.providerLabel}
        providerDetail={s.providerDetail}
        sttMode={s.sttMode}
        hasSarvamKey={s.hasSarvamKey}
        hasFreeKeys={s.hasFreeKeys}
        onSwitchProvider={s.switchProvider}
        locked={isProxyPhase && appMode === "talk"}
        hideBridge={appMode === "digital"}
        reportsCount={reportsCount}
        onOpenReports={() => setReportsOpen(true)}
        onOpenLanguageModal={() => setShowWelcome(true)}
        onResetDemo={handleFullDemoReset}
      />

      {/* Mode switcher — hidden during active proxy to avoid confusion */}
      {(appMode === "digital" || isBriefingPhase || isTakeawayPhase) && (
        <ModeSwitcher
          mode={appMode}
          onChange={(nextMode) => {
            s.abortAllTurns();
            setAppMode(nextMode);
            if (nextMode === "digital" && s.digitalStatus === "DIGITAL_IDLE") {
              s.startDigitalListening();
            }
          }}
        />
      )}

      {/* Non-intrusive Mic Unsupported / Denied Fallback Banner */}
      <AnimatePresence>
        {s.micWarning && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="relative z-30 w-full max-w-2xl mx-auto px-4 mt-1.5"
          >
            <div className="bg-amber-50/95 border border-amber-200 text-amber-900 rounded-2xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-sm leading-relaxed">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{t(s.micWarning === "mic_unsupported" ? "mic_unsupported_banner" : "mic_denied_banner")}</span>
              </div>
              <button
                type="button"
                onClick={s.dismissMicWarning}
                aria-label={t("close_label")}
                className="text-amber-600 hover:text-amber-900 p-0.5 rounded-lg hover:bg-amber-100/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Non-intrusive Error / Config Toast */}
      <AnimatePresence>
        {s.errorToast && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="relative z-30 w-full max-w-2xl mx-auto px-4 mt-1.5"
          >
            <div className="bg-red-50/95 backdrop-blur-sm border border-red-200 text-red-900 rounded-2xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-sm">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                <span>{s.errorToast}</span>
              </div>
              <button
                type="button"
                onClick={s.dismissError}
                aria-label="Dismiss error"
                className="text-red-500 hover:text-red-800 p-0.5 rounded-lg hover:bg-red-100/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smooth phase transitions */}
      <div className="flex-1 flex flex-col">
        {appMode === "digital" ? (
          <motion.div
            key="digital"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 flex flex-col"
          >
            <DigitalTaskScreen
              digitalStatus={s.digitalStatus}
              detectedLang={s.detectedLang}
              digitalCategoryId={s.digitalCategoryId}
              digitalSlots={s.digitalSlots}
              digitalHistory={s.digitalHistory}
              digitalAskingSlot={s.digitalAskingSlot}
              digitalPortalFields={s.digitalPortalFields}
              digitalReceipt={s.digitalReceipt}
              digitalCurrentQuestion={s.digitalCurrentQuestion}
              digitalPreviewLang={s.digitalPreviewLang}
              digitalGps={s.digitalGps}
              digitalPhotoDataUrl={s.digitalPhotoDataUrl}
              digitalAwaitingPhoto={s.digitalAwaitingPhoto}
              digitalOpenPhotoPickerTick={s.digitalOpenPhotoPickerTick}
              frequencyBars={s.frequencyBars}
              onStartListening={s.startDigitalListening}
              onStopListening={s.stopDigitalListening}
              onStartSlotVoice={s.startDigitalSlotVoice}
              onSendSlotReply={s.sendDigitalSlotReply}
              onUploadPhoto={s.uploadDigitalPhoto}
              onUpdateLandmark={s.updateDigitalLandmark}
              onCaptureGps={s.captureGps}
              onSubmitNow={s.submitDigitalNow}
              onSpeakCategory={s.speakDigitalCategory}
              onReplayConfirmation={s.replayDigitalConfirmation}
              onResetDigital={s.resetDigital}
              onSetPreviewLang={s.setDigitalPreviewLang}
            />
          </motion.div>
        ) : (
          <AnimatePresence mode="wait">
            {isBriefingPhase && (
              <motion.div
                key={phaseKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 flex flex-col"
              >
                <BriefingScreen
                  status={s.status}
                  audioLevel={s.audioLevel}
                  frequencyBars={s.frequencyBars}
                  briefTranscript={s.briefTranscript}
                  brief={s.brief}
                  sttMode={s.sttMode}
                  onStartVoiceBrief={s.startBriefing}
                  onStopVoiceBrief={() => s.stopBriefing()}
                  onSubmitTextBrief={s.submitTextBrief}
                  onStartProxy={s.startProxy}
                />
              </motion.div>
            )}

            {isProxyPhase && (
              <motion.div
                key={phaseKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 flex flex-col"
              >
                <ActiveProxyScreen
                  status={s.status}
                  statusDetail={s.statusDetail}
                  targetLang={s.targetLang}
                  banner={s.banner}
                  brief={s.brief}
                  checklist={s.checklist}
                  activeProbingLabel={s.activeProbingLabel}
                  transcripts={s.transcripts}
                  frequencyBars={s.frequencyBars}
                  vadMode={s.vadMode}
                  sttMode={s.sttMode}
                  isCapturingUserVoice={s.isCapturingUserVoice}
                  onBargeIn={s.triggerBargeIn}
                  onFinishLocalTurn={s.finishLocalTurnManually}
                  onWebSpeechCapture={s.captureLocalTurn}
                  onSubmitLocalText={s.submitLocalText}
                  onStartStepInVoice={s.startStepInVoice}
                  onStopStepInVoice={s.stopStepInVoice}
                  onSubmitStepInText={s.submitStepInText}
                  onWrapUp={s.wrapUpNow}
                />
              </motion.div>
            )}

            {isTakeawayPhase && s.takeaway && (
              <motion.div
                key={phaseKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                className="flex-1 flex flex-col"
              >
                <TakeawayScreen
                  takeaway={s.takeaway}
                  isSpeaking={s.status === "AGENT_SPEAKING"}
                  onReplay={s.replayTakeaway}
                  onAskFollowup={s.askFollowup}
                  onNewConversation={s.resetSession}
                />
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      <ApprovalSheet
        approval={s.pendingApproval}
        isCapturingVoice={s.isCapturingUserVoice}
        onStartVoiceDecision={s.startUserVoiceDecision}
        onStopVoiceDecision={s.stopUserVoiceDecision}
        onDecision={s.submitUserDecision}
      />

      {/* First-visit voice-first language onboarding modal */}
      <AnimatePresence>
        {showWelcome && (
          <WelcomeLanguageModal
            onSelect={(lang) => {
              syncLanguageChoice(lang);
              setShowWelcome(false);
            }}
            onDismiss={() => {
              syncLanguageChoice("en");
              setShowWelcome(false);
            }}
          />
        )}
      </AnimatePresence>

      {/* My Reports drawer */}
      <MyReportsDrawer
        isOpen={reportsOpen}
        onClose={() => setReportsOpen(false)}
        onCountChange={setReportsCount}
      />
    </div>
  );
}

export default App;
