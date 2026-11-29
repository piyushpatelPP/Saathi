import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Mic,
  Pencil,
  Send,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { BriefData, SttMode, TaskStatus } from "../types";
import { VoiceOrb } from "./VoiceOrb";
import { useLang } from "../contexts/LangContext";

interface BriefingScreenProps {
  status: TaskStatus;
  audioLevel: number;
  frequencyBars: number[];
  briefTranscript: string;
  brief: BriefData | null;
  sttMode: SttMode;
  onStartVoiceBrief: () => void;
  onStopVoiceBrief: () => void;
  onSubmitTextBrief: (text: string) => void;
  onStartProxy: () => void;
}

export const BriefingScreen: React.FC<BriefingScreenProps> = ({
  status,
  audioLevel,
  frequencyBars,
  briefTranscript,
  brief,
  sttMode,
  onStartVoiceBrief,
  onStopVoiceBrief,
  onSubmitTextBrief,
  onStartProxy,
}) => {
  const { t } = useLang();
  const [textInput, setTextInput] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);
  const briefCardRef = useRef<HTMLElement | null>(null);
  const isBriefing = status === "BRIEFING";
  const isParsing = status === "PARSING_BRIEF";
  const isBrowserStt = sttMode === "browser";

  useEffect(() => {
    if (brief) {
      window.setTimeout(() => {
        briefCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 120);
    }
  }, [brief]);

  const handleOrbPress = () => {
    if (isBriefing) {
      onStopVoiceBrief();
    } else if (!isParsing) {
      onStartVoiceBrief();
    }
  };

  const handleTextSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || isParsing) return;
    onSubmitTextBrief(textInput.trim());
    setTextInput("");
  };

  const loadIntoEditor = (value: string) => {
    setTextInput(value);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);
  };

  const helperCopy = isBriefing
    ? isBrowserStt
      ? t("brief_helper_browser")
      : t("brief_helper_listening")
    : isParsing
      ? t("brief_helper_parsing")
      : t("brief_helper_idle");

  return (
    <main
      className={`w-full max-w-2xl mx-auto px-4 py-5 flex-1 flex flex-col gap-4 ${
        !brief ? "justify-center pb-10" : "pb-12"
      }`}
    >
      {/* Main Hero Stage */}
      <motion.section
        animate={{
          borderColor: isBriefing
            ? "rgba(224, 90, 43, 0.48)"
            : isParsing
              ? "rgba(24, 24, 27, 0.25)"
              : "#E6E4DD",
          boxShadow: isBriefing
            ? "0 14px 44px rgba(224, 90, 43, 0.13)"
            : "0 4px 24px rgba(24, 24, 27, 0.04)",
        }}
        transition={{ duration: 0.28 }}
        className="relative overflow-hidden bg-white border rounded-[28px] p-5 sm:p-8 flex flex-col items-center text-center"
      >
        {/* Indeterminate progress line while parsing */}
        <AnimatePresence>
          {isParsing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute top-0 inset-x-0 h-1 bg-[#F7F6F2] overflow-hidden"
            >
              <div className="h-full bg-gradient-to-r from-[#E05A2B]/60 via-[#E05A2B] to-[#E05A2B]/60 progress-sweep rounded-full" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Ambient stage radial depth */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 saathi-dot-grid transition-opacity duration-500 ${
            isBriefing ? "opacity-70" : "opacity-35"
          }`}
        />
        <motion.div
          aria-hidden="true"
          animate={{
            opacity: isBriefing ? 0.22 : isParsing ? 0.14 : 0.08,
            scale: isBriefing ? 1.15 : 1,
          }}
          transition={{ duration: 0.45 }}
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 rounded-full bg-[#E05A2B] blur-[90px]"
        />

        <div className="relative z-10 w-full flex flex-col items-center">
          {/* Lightweight Human Badge */}
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F7F6F2] border border-[#E6E4DD] text-[11px] font-semibold text-[#52525B] mb-3.5">
            <Sparkles className={`w-3.5 h-3.5 text-[#E05A2B] ${isBriefing ? "animate-pulse" : ""}`} />
            {isBriefing
              ? t("listening")
              : isParsing
                ? t("brief_helper_parsing")
                : t("app_tagline")}
          </div>

          <h1 className="text-2xl sm:text-[34px] font-extrabold tracking-tight text-[#18181B] leading-relaxed sm:leading-[1.22]">
            {t("what_should_i_handle")}
          </h1>
          <p className="text-sm sm:text-[15px] text-[#71717A] mt-2 max-w-md leading-relaxed">
            {helperCopy}
          </p>

          {/* Compact 3-Step Flow Strip (on fresh load before brief exists) */}
          {!brief && !isBriefing && !isParsing && (
            <div className="mt-5 grid grid-cols-3 gap-1.5 sm:gap-2.5 w-full max-w-md text-left">
              <div className="min-w-0 flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-2xl bg-[#F7F6F2]/90 border border-[#ECEAE3]">
                <span className="w-6 h-6 rounded-lg bg-white border border-[#E6E4DD] flex items-center justify-center shrink-0">
                  <Mic className="w-3.5 h-3.5 text-[#E05A2B]" />
                </span>
                <div className="min-w-0 w-full">
                  <div className="text-[11px] font-bold text-[#18181B] leading-tight">{t("step1_label")}</div>
                  <div className="text-[10px] text-[#71717A] leading-tight">{t("step1_sub")}</div>
                </div>
              </div>

              <div className="min-w-0 flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-2xl bg-[#F7F6F2]/90 border border-[#ECEAE3]">
                <span className="w-6 h-6 rounded-lg bg-white border border-[#E6E4DD] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-3.5 h-3.5 text-[#18181B]" />
                </span>
                <div className="min-w-0 w-full">
                  <div className="text-[11px] font-bold text-[#18181B] leading-tight">{t("step2_label")}</div>
                  <div className="text-[10px] text-[#71717A] leading-tight">{t("step2_sub")}</div>
                </div>
              </div>

              <div className="min-w-0 flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-2xl bg-[#F7F6F2]/90 border border-[#ECEAE3]">
                <span className="w-6 h-6 rounded-lg bg-white border border-[#E6E4DD] flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#10B981]" />
                </span>
                <div className="min-w-0 w-full">
                  <div className="text-[11px] font-bold text-[#18181B] leading-tight">{t("step3_label")}</div>
                  <div className="text-[10px] text-[#71717A] leading-tight">{t("step3_sub")}</div>
                </div>
              </div>
            </div>
          )}

          {/* Sculpted Voice Orb Area */}
          <div className={`${brief ? "my-4" : "my-6 sm:my-7"} flex flex-col items-center gap-2`}>
            <VoiceOrb
              status={status}
              audioLevel={audioLevel}
              frequencyBars={frequencyBars}
              onPress={handleOrbPress}
              size={brief ? "sm" : "lg"}
            />
            {!isBriefing && !isParsing && !brief && (
              <span className="font-mono-tech text-[10px] uppercase tracking-widest text-[#A1A1AA]">
                {t("tap_mic_to_brief")}
              </span>
            )}
          </div>

          {isBriefing && (
            <motion.button
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              type="button"
              onClick={onStopVoiceBrief}
              className="mb-4 px-5 py-2 rounded-full bg-[#18181B] text-white text-xs font-semibold tracking-wide cursor-pointer hover:bg-[#27272A] shadow-sm transition"
            >
              {t("finish_briefing")}
            </motion.button>
          )}

          {/* Heard Transcript Bubble */}
          <AnimatePresence>
            {briefTranscript && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="w-full text-left bg-[#F7F6F2] border border-[#E6E4DD] rounded-2xl px-4 py-3 text-sm text-[#27272A] mb-3.5 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#71717A] block mb-0.5">
                    {t("heard_label")}
                  </span>
                  <p className="font-medium leading-snug">“{briefTranscript}”</p>
                </div>
                {!isBriefing && !isParsing && (
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(briefTranscript)}
                    title={t("edit_label")}
                    className="shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white border border-[#E6E4DD] text-[#52525B] hover:text-[#18181B] hover:border-[#D4D1C8] transition cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    {t("edit_label")}
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Polished Text Brief Form */}
          <form
            onSubmit={handleTextSubmit}
            className="w-full min-w-0 flex items-center gap-1.5 sm:gap-2 bg-[#F7F6F2] border border-[#E6E4DD] rounded-2xl p-1.5 focus-within:bg-white focus-within:border-[#E05A2B] focus-within:ring-4 focus-within:ring-[#E05A2B]/10 transition-all"
          >
            <input
              ref={inputRef}
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder={t("type_here_placeholder")}
              disabled={isBriefing || isParsing}
              className="min-w-0 flex-1 bg-transparent px-2.5 sm:px-3 py-2 text-sm text-[#18181B] placeholder:text-[#A1A1AA] focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!textInput.trim() || isBriefing || isParsing}
              aria-label="Submit text brief"
              className="shrink-0 px-3 sm:px-3.5 py-2.5 rounded-xl bg-[#18181B] text-white disabled:opacity-30 hover:bg-[#27272A] transition flex items-center gap-1.5 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
            >
              <span className="hidden sm:inline">{t("prepare_btn")}</span>
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {isBrowserStt && (
            <p className="text-[11px] text-[#71717A] mt-2.5 text-center leading-relaxed">
              {t("browser_stt_note")}
            </p>
          )}
        </div>
      </motion.section>

      {/* Compact Executive LIVE BRIEF Mission Card */}
      <AnimatePresence>
        {brief && (
          <motion.section
            ref={briefCardRef}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="bg-white border border-[#E6E4DD] rounded-[28px] p-5 sm:p-6 shadow-[0_10px_32px_rgba(24,24,27,0.06)] flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E05A2B] shadow-[0_0_8px_rgba(224,90,43,0.6)]" />
                <span className="font-mono-tech text-[11px] font-bold uppercase tracking-widest text-[#18181B]">
                  {t("mission_ready")}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold px-3 py-1 rounded-full bg-[#F7F6F2] border border-[#E6E4DD] text-[#3F3F46]">
                  {brief.local_context_role} · “{brief.persona_hint}”
                </span>
                {brief.raw_instruction && (
                  <button
                    type="button"
                    onClick={() => loadIntoEditor(brief.raw_instruction)}
                    title="Tweak instructions"
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-white hover:bg-[#F7F6F2] border border-[#E6E4DD] text-[#52525B] transition cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    {t("edit_label")}
                  </button>
                )}
              </div>
            </div>

            <div className="bg-[#F7F6F2] border border-[#ECEAE3] rounded-2xl px-4 py-3">
              <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                {t("objective_label")}
              </div>
              <p className="text-[15px] sm:text-base font-bold text-[#18181B] mt-0.5 leading-snug">
                {brief.objective}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                  {t("checklist_label")} ({brief.checklist.length})
                </span>
                <span className="text-[11px] text-[#A1A1AA]">{t("tracked_live_hint")}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {brief.checklist.map((item, idx) => (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.22, delay: idx * 0.05 }}
                    className="flex items-start gap-2.5 text-xs sm:text-sm text-[#27272A] bg-[#F7F6F2]/75 border border-[#ECEAE3] rounded-xl px-3.5 py-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                    <div className="leading-snug">
                      <span className="font-semibold text-[#18181B]">{item.label}</span>
                      <span className="text-[#71717A]"> — {item.question_intent}</span>
                    </div>
                  </motion.li>
                ))}
              </ul>
            </div>

            {brief.hard_guardrails.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                {brief.hard_guardrails.map((g, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full bg-amber-50 border border-amber-200/90 text-amber-900"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-[#D97706]" />
                    {g}
                  </span>
                ))}
              </div>
            )}

            <motion.button
              type="button"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.985 }}
              onClick={onStartProxy}
              className="group w-full mt-1 py-4 px-5 rounded-2xl bg-gradient-to-b from-[#27272A] to-[#18181B] hover:from-[#303036] hover:to-[#18181B] text-white font-bold text-[15px] flex items-center justify-center gap-2.5 shadow-[0_8px_24px_rgba(24,24,27,0.22)] transition cursor-pointer"
            >
              <span>{t("start_talking_btn")}</span>
              <ArrowRight className="w-4 h-4 text-[#E05A2B] group-hover:translate-x-0.5 transition-transform" />
            </motion.button>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
};
