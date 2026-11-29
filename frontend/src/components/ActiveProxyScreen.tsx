import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Hand,
  Loader2,
  Maximize2,
  Mic,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type {
  BriefData,
  ChecklistItem,
  NativeBanner,
  SttMode,
  TaskStatus,
  TranscriptEntry,
} from "../types";
import { useLang } from "../contexts/LangContext";

interface ActiveProxyScreenProps {
  status: TaskStatus;
  statusDetail: string;
  targetLang: string;
  banner: NativeBanner;
  brief: BriefData | null;
  checklist: ChecklistItem[];
  activeProbingLabel: string | null;
  transcripts: TranscriptEntry[];
  frequencyBars: number[];
  vadMode: "silero" | "rms";
  sttMode: SttMode;
  isCapturingUserVoice: boolean;
  onBargeIn: () => void;
  onFinishLocalTurn: () => void;
  onWebSpeechCapture: () => void;
  onSubmitLocalText: (text: string) => void;
  onStartStepInVoice: () => void;
  onStopStepInVoice: () => void;
  onSubmitStepInText: (text: string) => void;
  onWrapUp: () => void;
}

const QUICK_STEER_CHIPS = [
  "Ask if they take UPI",
  "Ask exact timing / how long",
  "Confirm total cost & wrap up",
];

const CONSOLE_BAR_ORDER = [14, 12, 10, 8, 6, 4, 2, 0, 1, 3, 5, 7, 9, 11, 13, 15];

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const ActiveProxyScreen: React.FC<ActiveProxyScreenProps> = ({
  status,
  statusDetail,
  banner,
  brief,
  checklist,
  activeProbingLabel,
  transcripts,
  frequencyBars,
  vadMode,
  sttMode,
  isCapturingUserVoice,
  onBargeIn,
  onFinishLocalTurn,
  onWebSpeechCapture,
  onSubmitLocalText,
  onStartStepInVoice,
  onStopStepInVoice,
  onSubmitStepInText,
  onWrapUp,
}) => {
  const { t: tr } = useLang();
  const [showFullTranscript, setShowFullTranscript] = useState(false);
  const [manualLocalText, setManualLocalText] = useState("");
  const [stepInOpen, setStepInOpen] = useState(false);
  const [stepInText, setStepInText] = useState("");
  const [showCueModal, setShowCueModal] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const prevStatusRef = useRef<TaskStatus>(status);

  const isSpeaking = status === "AGENT_SPEAKING";
  const isListening = status === "LISTENING_TO_LOCAL";
  const isThinking = status === "THINKING" || status === "WRAPPING_UP";
  const isNeedsUser = status === "NEEDS_USER_CALL";
  const isBrowserStt = sttMode === "browser";
  const roleLabel = brief?.local_context_role || "Local";

  // Live session timer
  useEffect(() => {
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (status === "THINKING" || status === "AGENT_SPEAKING") {
      setStepInOpen(false);
    }
    if (prevStatusRef.current !== status) {
      prevStatusRef.current = status;
      if (
        typeof navigator !== "undefined" &&
        "vibrate" in navigator &&
        (status === "LISTENING_TO_LOCAL" || status === "AGENT_SPEAKING" || status === "NEEDS_USER_CALL")
      ) {
        navigator.vibrate(status === "NEEDS_USER_CALL" ? [40, 40, 60] : 25);
      }
    }
  }, [status]);

  // Auto-scroll inline live dialogue feed on new messages or thinking indicator
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [transcripts.length, isThinking]);

  const verifiedCount = checklist.filter((c) => c.status === "verified").length;
  const progressPct = checklist.length > 0 ? Math.round((verifiedCount / checklist.length) * 100) : 0;
  const visibleTranscripts = showFullTranscript ? transcripts : transcripts.slice(-5);

  const handleManualLocalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualLocalText.trim()) return;
    onSubmitLocalText(manualLocalText.trim());
    setManualLocalText("");
  };

  const humanStatusHeadline = isListening
    ? `${tr("listening_to_prefix")} ${roleLabel}…`
    : isSpeaking
      ? tr("speaking")
      : isThinking
        ? tr("crafting_reply")
        : isNeedsUser
          ? tr("decision_needed")
          : statusDetail || tr("live_badge");

  const consoleGlowColor = isListening
    ? "rgba(16, 185, 129, 0.22)"
    : isSpeaking
      ? "rgba(224, 90, 43, 0.24)"
      : isThinking
        ? "rgba(217, 119, 6, 0.2)"
        : "rgba(255, 255, 255, 0.06)";

  return (
    <main className="w-full max-w-2xl mx-auto px-4 pt-3 pb-44 flex flex-col gap-3.5">
      {/* Obsidian Live Hero Console */}
      <section className="relative overflow-hidden bg-[#18181B] text-white rounded-[28px] p-4 sm:p-5 shadow-[0_16px_44px_rgba(24,24,27,0.22)] border border-zinc-800/90 flex flex-col gap-3.5">
        {/* Reactive ambient internal glow */}
        <motion.div
          aria-hidden="true"
          animate={{ backgroundColor: consoleGlowColor }}
          transition={{ duration: 0.5 }}
          className="pointer-events-none absolute -top-20 -right-12 w-64 h-64 rounded-full blur-[70px]"
        />
        {isThinking && <div className="absolute inset-0 shimmer pointer-events-none" />}

        {/* Top Console Meta Bar */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isListening ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono-tech text-[10px] font-bold tracking-wider">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                {tr("rec_live_mic")}
              </span>
            ) : isSpeaking ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#E05A2B]/25 border border-[#E05A2B]/55 text-orange-300 font-mono-tech text-[10px] font-bold tracking-wider">
                <Volume2 className="w-3 h-3 animate-pulse" />
                {tr("status_speaking_pill")}
              </span>
            ) : isThinking ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono-tech text-[10px] font-bold tracking-wider">
                <Loader2 className="w-3 h-3 animate-spin" />
                {tr("status_thinking_pill")}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-700/80 text-zinc-200 font-mono-tech text-[10px] font-bold tracking-wider">
                {statusDetail || "ACTIVE"}
              </span>
            )}
            <span className="font-mono-tech text-[10px] text-zinc-400 hidden sm:inline">
              {isBrowserStt ? "BROWSER STT" : vadMode === "silero" ? "SILERO VAD" : "RMS VAD"}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="inline-flex items-center gap-1 font-mono-tech text-[11px] text-zinc-400">
              <Clock className="w-3 h-3" />
              {formatDuration(elapsedSec)}
            </span>

            {/* Checklist Progress Dots */}
            <div className="flex items-center gap-1.5 bg-zinc-900/90 border border-zinc-800 px-2.5 py-1 rounded-full">
              <div className="flex items-center gap-1">
                {checklist.map((item) => (
                  <span
                    key={item.id}
                    className={`w-2 h-2 rounded-full transition-colors ${
                      item.status === "verified"
                        ? "bg-[#10B981]"
                        : item.status === "probing"
                          ? "bg-[#F59E0B] animate-pulse"
                          : "bg-zinc-600"
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono-tech text-[10px] text-zinc-200 font-semibold">
                {verifiedCount}/{checklist.length}
              </span>
            </div>
          </div>
        </div>

        {/* Central Prominent Acoustic Visualizer Stage */}
        <div className="relative z-10 bg-zinc-900/80 border border-zinc-800/90 rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-all ring-1 ring-inset ring-white/15 ${
                  isListening
                    ? "bg-[#10B981] text-white glow-pulse-green"
                    : isSpeaking
                      ? "bg-[#E05A2B] text-white glow-pulse-orange"
                      : isThinking
                        ? "bg-amber-500/20 text-amber-300 border border-amber-400/30"
                        : "bg-zinc-800 text-zinc-200"
                }`}
              >
                {isThinking ? (
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 typing-dot" />
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 typing-dot" />
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-300 typing-dot" />
                  </div>
                ) : isSpeaking ? (
                  <Volume2 className="w-6 h-6" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </div>

              <div className="min-w-0">
                <div className="text-base sm:text-xl font-bold text-white tracking-tight truncate">
                  {humanStatusHeadline}
                </div>
                {brief && (
                  <div className="text-xs text-zinc-400 truncate mt-0.5 leading-relaxed">
                    {tr("goal_prefix")}: {brief.objective}
                  </div>
                )}
              </div>
            </div>

            {isSpeaking && (
              <button
                type="button"
                onClick={onBargeIn}
                className="shrink-0 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-white transition cursor-pointer"
              >
                {tr("interrupt_btn")}
              </button>
            )}
          </div>

          {/* Large Responsive Live Waveform Bar Row */}
          <div className="flex items-center justify-between gap-1.5 h-11 px-2 bg-black/25 rounded-xl border border-white/[0.05]">
            {isThinking ? (
              <div className="w-full flex items-center justify-center gap-2.5">
                {[0, 1, 2, 3, 4].map((dot) => (
                  <span
                    key={dot}
                    style={{ animationDelay: `${dot * 0.12}s` }}
                    className="w-2.5 h-2.5 rounded-full bg-amber-400 typing-dot"
                  />
                ))}
              </div>
            ) : (
              CONSOLE_BAR_ORDER.map((binIdx, idx) => {
                const v = frequencyBars[binIdx] ?? 0.08;
                const heightPx =
                  isSpeaking || isListening ? Math.max(6, Math.round(v * 36)) : 5;
                return (
                  <motion.span
                    key={idx}
                    animate={{ height: heightPx }}
                    transition={{ type: "spring", stiffness: 360, damping: 24 }}
                    className={`flex-1 max-w-[10px] rounded-full ${
                      isListening
                        ? "bg-gradient-to-t from-emerald-500 to-emerald-300"
                        : isSpeaking
                          ? "bg-gradient-to-t from-[#E05A2B] to-orange-300"
                          : "bg-zinc-700"
                    }`}
                  />
                );
              })
            )}
          </div>
        </div>

        {/* High-Contrast Face-to-Face Native Cue Card (Show to Local Person) */}
        <div className="relative z-10 bg-white/[0.06] border border-white/12 rounded-2xl px-4 py-3 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono-tech text-[10px] uppercase tracking-widest text-orange-400 font-bold">
                {tr("show_to_prefix")} {roleLabel}
              </span>
            </div>
            <p className="text-lg sm:text-[20px] font-bold text-white leading-snug">
              {banner.native}
            </p>
            <p className="text-xs sm:text-[13px] text-zinc-300 mt-1">{banner.english}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowCueModal(true)}
            title="Expand full-screen card to show"
            aria-label="Expand face-to-face card"
            className="shrink-0 p-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-zinc-200 transition cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* Sleek Mission Checklist Progress Line */}
        {checklist.length > 0 && (
          <div className="relative z-10 flex items-center gap-2.5 pt-0.5">
            <div className="flex-1 h-1.5 bg-zinc-800 rounded-full overflow-hidden">
              <motion.div
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="h-full bg-gradient-to-r from-[#10B981] to-emerald-400 rounded-full"
              />
            </div>
            <span className="font-mono-tech text-[10px] text-zinc-400 shrink-0">
              {progressPct}% {tr("sorted_suffix")}
            </span>
          </div>
        )}
      </section>

      {/* Two-Sided Chat-Bubble Live Dialogue Feed */}
      <section className="bg-white border border-[#E6E4DD] rounded-[24px] p-4 shadow-[0_2px_12px_rgba(24,24,27,0.03)] flex flex-col gap-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E05A2B]" />
            <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#71717A]">
              {tr("live_dialogue_label")} ({transcripts.length})
            </span>
          </div>
          {transcripts.length > 5 && (
            <button
              type="button"
              onClick={() => setShowFullTranscript((o) => !o)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E05A2B] hover:underline cursor-pointer"
            >
              {showFullTranscript ? (
                <>
                  Recent 5 <ChevronUp className="w-3.5 h-3.5" />
                </>
              ) : (
                <>
                  Show all ({transcripts.length}) <ChevronDown className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>

        <div className="flex flex-col gap-2.5 max-h-64 overflow-y-auto pr-1 saathi-scroll">
          {visibleTranscripts.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] text-center py-4">
              {tr("starting_convo")}
            </p>
          ) : (
            visibleTranscripts.map((t) => {
              const isSaathi = t.speaker === "saathi";
              const isLocal = t.speaker === "local";
              return (
                <motion.div
                  key={t.id}
                  initial={{ opacity: 0, x: isSaathi ? -10 : 10, y: 4 }}
                  animate={{ opacity: 1, x: 0, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className={`flex flex-col max-w-[88%] ${
                    isSaathi ? "self-start items-start" : "self-end items-end"
                  }`}
                >
                  <span className="font-mono-tech text-[9px] uppercase tracking-wider text-[#71717A] px-2 mb-0.5">
                    {isSaathi ? "Saathi" : isLocal ? roleLabel : "You · Steer"}
                  </span>
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 text-xs shadow-2xs ${
                      isSaathi
                        ? "rounded-tl-sm bg-[#F7F6F2] border border-[#E6E4DD] text-[#18181B]"
                        : isLocal
                          ? "rounded-tr-sm bg-emerald-50/90 border border-emerald-200/80 text-[#18181B]"
                          : "rounded-tr-sm bg-orange-50/95 border border-orange-200/80 text-[#18181B]"
                    }`}
                  >
                    <div className="font-semibold text-[13.5px] leading-snug">{t.text}</div>
                    {t.gloss && (
                      <div className="text-[#71717A] mt-1 italic text-[11px] leading-snug">
                        {t.gloss}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })
          )}

          {isThinking && (
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              className="self-start rounded-2xl rounded-tl-sm px-3.5 py-2.5 bg-[#F7F6F2] border border-[#ECEAE3] flex items-center gap-2"
            >
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#71717A]">
                {tr("saathi_replying")}
              </span>
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#E05A2B] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#E05A2B] typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#E05A2B] typing-dot" />
              </div>
            </motion.div>
          )}
          <div ref={feedEndRef} />
        </div>
      </section>

      {/* Real-Time Animated Fact Tracker with Mission Progress Bar & Guardrails */}
      <section className="flex flex-col gap-2.5">
        <div className="bg-white/90 border border-[#E6E4DD] rounded-2xl px-3.5 py-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#18181B]">
              {tr("checklist_label")}: {verifiedCount}/{checklist.length} {tr("verified_short")}
            </span>
            {brief && brief.hard_guardrails.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {brief.hard_guardrails.map((g, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-900"
                  >
                    <ShieldAlert className="w-3 h-3 text-[#D97706]" />
                    {tr("guardrail_label")}: {g}
                  </span>
                ))}
              </div>
            )}
          </div>
          <div className="h-1.5 w-full bg-[#F7F6F2] rounded-full overflow-hidden">
            <motion.div
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="h-full bg-gradient-to-r from-[#10B981] to-emerald-400 rounded-full"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {checklist.map((item) => {
            if (item.status === "verified") {
              return (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0.75, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.25 }}
                  className="verify-flash bg-white border border-[#E6E4DD] rounded-2xl px-3.5 py-3 shadow-[0_2px_6px_rgba(0,0,0,0.03)] flex items-start gap-2.5"
                >
                  <motion.div
                    initial={{ scale: 0.5 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", stiffness: 420, damping: 20 }}
                    className="mt-0.5 shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
                  </motion.div>
                  <div className="min-w-0 flex-1">
                    <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                      {item.label}
                    </div>
                    <div className="text-sm font-bold text-[#18181B] mt-0.5 leading-snug">
                      {item.verified_value}
                    </div>
                  </div>
                </motion.div>
              );
            }

            if (item.status === "probing") {
              return (
                <motion.div
                  key={item.id}
                  layout
                  className="bg-amber-50/90 border border-amber-300/80 rounded-2xl px-3.5 py-3 flex items-start gap-2.5 shadow-2xs"
                >
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] animate-ping shrink-0 mt-1" />
                  <div className="min-w-0 flex-1">
                    <div className="font-mono-tech text-[10px] font-bold uppercase tracking-wider text-[#B45309]">
                      {tr("checking_prefix")} · {item.label}
                    </div>
                    <div className="text-xs font-medium text-[#78350F] mt-0.5 truncate">
                      {activeProbingLabel || item.question_intent}
                    </div>
                  </div>
                </motion.div>
              );
            }

            return (
              <div
                key={item.id}
                className="bg-[#F7F6F2]/80 border border-[#E6E4DD] rounded-2xl px-3.5 py-2.5 flex items-center gap-2.5 opacity-65"
              >
                <Circle className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                <div className="min-w-0 truncate">
                  <span className="text-xs font-semibold text-[#52525B]">{item.label}</span>
                  <span className="text-[11px] text-[#A1A1AA] ml-1.5">{tr("queued_label")}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Full-Screen High-Contrast Face-to-Face Show Card Modal */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {showCueModal && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setShowCueModal(false)}
                className="fixed inset-0 z-50 bg-[#18181B]/95 backdrop-blur-md p-6 flex flex-col items-center justify-center text-center"
              >
                <button
                  type="button"
                  onClick={() => setShowCueModal(false)}
                  aria-label="Close full-screen cue"
                  className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
                <div className="max-w-lg flex flex-col items-center gap-4">
                  <span className="font-mono-tech text-xs uppercase tracking-widest text-orange-400 font-bold px-3 py-1 rounded-full bg-white/10">
                    {tr("speak_behalf_badge")}
                  </span>
                  <p className="text-3xl sm:text-4xl font-extrabold text-white leading-tight">
                    {banner.native}
                  </p>
                  <p className="text-base text-zinc-400">{banner.english}</p>
                  <span className="text-xs text-zinc-500 mt-4">{tr("tap_return_hint")}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Floating Step-In & Quick-Steer Drawer */}
      <AnimatePresence>
        {stepInOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-4 bottom-32 max-w-2xl mx-auto z-30 bg-white border border-[#E05A2B]/35 rounded-3xl p-4 shadow-[0_20px_50px_rgba(24,24,27,0.22)] flex flex-col gap-3"
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#E05A2B] font-bold">
                {tr("steer_header")}
              </span>
              <button
                type="button"
                onClick={() => setStepInOpen(false)}
                aria-label="Close steer drawer"
                className="p-1 rounded-lg text-[#71717A] hover:text-[#18181B] hover:bg-[#F7F6F2] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1-Tap Quick Steer Chips */}
            <div className="flex flex-wrap gap-1.5">
              {[tr("steer_chip_1"), tr("steer_chip_2"), tr("steer_chip_3")].map((chip, cIdx) => (
                <button
                  key={cIdx}
                  type="button"
                  onClick={() => {
                    onSubmitStepInText(QUICK_STEER_CHIPS[cIdx] ?? chip);
                    setStepInOpen(false);
                  }}
                  className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F7F6F2] hover:bg-orange-50 border border-[#E6E4DD] hover:border-orange-200 text-[#3F3F46] hover:text-[#C2410C] transition cursor-pointer leading-relaxed"
                >
                  {chip}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isCapturingUserVoice) {
                    onStopStepInVoice();
                    setStepInOpen(false);
                  } else {
                    onStartStepInVoice();
                  }
                }}
                className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition ${
                  isCapturingUserVoice
                    ? "bg-[#E05A2B] text-white animate-pulse"
                    : "bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#E6E4DD] text-[#18181B]"
                }`}
              >
                {isCapturingUserVoice ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current" />
                    {tr("send_voice_btn")}
                  </>
                ) : (
                  <>
                    <Mic className="w-3.5 h-3.5 text-[#E05A2B]" />
                    {tr("speak_btn")}
                  </>
                )}
              </button>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!stepInText.trim()) return;
                  onSubmitStepInText(stepInText.trim());
                  setStepInText("");
                  setStepInOpen(false);
                }}
                className="min-w-0 flex-1 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={stepInText}
                  onChange={(e) => setStepInText(e.target.value)}
                  placeholder={tr("steer_input_placeholder")}
                  className="min-w-0 flex-1 bg-[#F7F6F2] border border-[#E6E4DD] rounded-xl px-3 py-2 text-xs sm:text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E05A2B]"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={!stepInText.trim()}
                  aria-label="Send steer instruction"
                  className="shrink-0 p-2.5 rounded-xl bg-[#18181B] text-white disabled:opacity-35 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Glassmorphism Bottom Tactile Thumb Dock */}
      <div className="fixed bottom-0 inset-x-0 bg-[#F7F6F2]/88 backdrop-blur-xl border-t border-[#E6E4DD] shadow-[0_-8px_32px_rgba(24,24,27,0.06)] px-4 py-3 z-20">
        <div className="max-w-2xl mx-auto flex flex-col gap-2">
          {/* Noisy-environment local text override + manual mic flush */}
          <form onSubmit={handleManualLocalSubmit} className="flex items-center gap-1.5 min-w-0">
            <input
              type="text"
              value={manualLocalText}
              onChange={(e) => setManualLocalText(e.target.value)}
              placeholder={tr("noisy_placeholder")}
              disabled={isThinking || isNeedsUser}
              className="min-w-0 flex-1 bg-white/95 border border-[#E6E4DD] rounded-xl px-3.5 py-2 text-xs sm:text-[13px] text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none focus:border-[#E05A2B] disabled:opacity-60 transition"
            />
            {isListening && isBrowserStt && (
              <button
                type="button"
                onClick={onWebSpeechCapture}
                title="Capture local voice via browser mic"
                className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition"
              >
                <Mic className="w-3.5 h-3.5" />
                {tr("speak_btn")}
              </button>
            )}
            {isListening && !isBrowserStt && (
              <button
                type="button"
                onClick={onFinishLocalTurn}
                title="Process recorded voice immediately"
                className="px-3 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shrink-0 cursor-pointer transition"
              >
                {tr("send_mic_btn")}
              </button>
            )}
            <button
              type="submit"
              disabled={!manualLocalText.trim() || isThinking || isNeedsUser}
              aria-label="Send local response text"
              className="p-2.5 rounded-xl bg-[#18181B] text-white disabled:opacity-30 cursor-pointer transition"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          <div className="flex items-center gap-2.5">
            {isSpeaking ? (
              <button
                type="button"
                onClick={() => {
                  onBargeIn();
                  setStepInOpen(true);
                }}
                className="flex-1 py-3 px-4 rounded-2xl bg-[#E05A2B] hover:bg-[#cf4e20] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition cursor-pointer"
              >
                <Hand className="w-4 h-4" />
                {tr("step_in_steer")}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const next = !stepInOpen;
                  if (next) onBargeIn();
                  setStepInOpen(next);
                }}
                className="flex-1 py-3 px-4 rounded-2xl bg-white hover:bg-[#ECEAE3] border border-[#E6E4DD] text-[#18181B] font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Hand className="w-4 h-4 text-[#E05A2B]" />
                {stepInOpen ? tr("close_label") : tr("step_in_steer")}
              </button>
            )}

            <button
              type="button"
              onClick={onWrapUp}
              className="py-3 px-5 rounded-2xl bg-gradient-to-b from-[#27272A] to-[#18181B] hover:from-[#303036] hover:to-[#18181B] text-white font-bold text-sm flex items-center justify-center gap-1.5 shrink-0 shadow-sm transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#E05A2B]" />
              {tr("wrap_up_explain")}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
};
