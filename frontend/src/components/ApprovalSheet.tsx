import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { AlertTriangle, Check, MessageSquareReply, Mic, Sparkles, Square, X } from "lucide-react";
import type { ApprovalContext } from "../types";
import { useLang } from "../contexts/LangContext";

interface ApprovalSheetProps {
  approval: ApprovalContext | null;
  isCapturingVoice: boolean;
  onStartVoiceDecision: () => void;
  onStopVoiceDecision: () => void;
  onDecision: (decision: "approve" | "counter" | "decline" | "voice", note?: string) => void;
}

export const ApprovalSheet: React.FC<ApprovalSheetProps> = ({
  approval,
  isCapturingVoice,
  onStartVoiceDecision,
  onStopVoiceDecision,
  onDecision,
}) => {
  const { t } = useLang();
  const [counterNote, setCounterNote] = useState("");
  const [showCounterInput, setShowCounterInput] = useState(false);

  useEffect(() => {
    setCounterNote("");
    setShowCounterInput(false);
  }, [approval]);

  return (
    <AnimatePresence>
      {approval && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-zinc-950/55 backdrop-blur-md p-4 sm:p-6"
        >
          <motion.div
            initial={{ y: 80, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: 80, scale: 0.97, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="w-full max-w-xl bg-white border border-[#E6E4DD] rounded-[28px] overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.32)]"
          >
            {/* Top urgency accent strip */}
            <div className="h-1.5 w-full bg-gradient-to-r from-[#D97706] via-[#E05A2B] to-[#D97706]" />

            <div className="p-5 sm:p-6 flex flex-col gap-4">
              {/* Header */}
              <div className="flex items-start gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-6 h-6 text-[#D97706]" />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-flex items-center gap-1.5 font-mono-tech text-[10px] uppercase tracking-widest text-[#B45309] font-bold mb-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D97706] animate-pulse" />
                    {t("guardrail_your_call")}
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#18181B] leading-snug">
                    {approval.conflict_summary}
                  </h2>
                  {approval.spoken_prompt && (
                    <p className="text-xs sm:text-[13px] text-[#71717A] mt-1 leading-relaxed">
                      {approval.spoken_prompt}
                    </p>
                  )}
                </div>
              </div>

              {/* Quoted local statement */}
              <div className="bg-[#F7F6F2] border border-[#E6E4DD] border-l-4 border-l-[#D97706] rounded-2xl px-4 py-3 text-sm text-[#27272A]">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-[#71717A] block mb-0.5">
                  {t("they_said")}
                </span>
                <span className="font-semibold leading-snug">“{approval.local_statement}”</span>
              </div>

              {/* Voice decision bar */}
              <button
                type="button"
                onClick={isCapturingVoice ? onStopVoiceDecision : onStartVoiceDecision}
                className={`w-full py-3.5 px-4 rounded-2xl border font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                  isCapturingVoice
                    ? "bg-[#E05A2B] border-[#E05A2B] text-white glow-pulse-orange"
                    : "bg-[#F7F6F2] hover:bg-[#ECEAE3] border-[#E6E4DD] text-[#18181B]"
                }`}
              >
                {isCapturingVoice ? (
                  <>
                    <Square className="w-4 h-4 fill-current" />
                    Tap to Send Voice Decision
                  </>
                ) : (
                  <>
                    <Mic className="w-4 h-4 text-[#E05A2B]" />
                    Speak Your Decision (Hands-Free)
                  </>
                )}
              </button>

              {/* AI suggested counter */}
              {approval.recommended_counter && !showCounterInput && (
                <button
                  type="button"
                  onClick={() => onDecision("counter", approval.recommended_counter || undefined)}
                  className="w-full py-3 px-4 rounded-2xl bg-amber-50 hover:bg-amber-100/90 border border-amber-200 text-[#92400E] text-sm font-semibold flex items-center justify-between gap-2 transition cursor-pointer"
                >
                  <span className="flex items-center gap-2 text-left">
                    <Sparkles className="w-4 h-4 text-[#D97706] shrink-0" />
                    <span>Quick Counter: {approval.recommended_counter}</span>
                  </span>
                  <span className="font-mono-tech text-[10px] uppercase tracking-wider shrink-0 bg-white px-2.5 py-0.5 rounded-full border border-amber-200 font-bold">
                    1-Tap
                  </span>
                </button>
              )}

              {/* Counter input */}
              {showCounterInput && (
                <div className="flex items-center gap-2 min-w-0 bg-[#F7F6F2] border border-[#E6E4DD] rounded-2xl p-1.5">
                  <input
                    type="text"
                    value={counterNote}
                    onChange={(e) => setCounterNote(e.target.value)}
                    placeholder={approval.recommended_counter || "Enter your counter / instruction…"}
                    className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-[#18181B] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onDecision("counter", counterNote.trim() || approval.recommended_counter || undefined);
                      setCounterNote("");
                      setShowCounterInput(false);
                    }}
                    className="shrink-0 px-4 py-2 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-sm font-semibold cursor-pointer transition"
                  >
                    Send
                  </button>
                </div>
              )}

              {/* Decision action grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => onDecision("approve")}
                  className="py-3.5 px-3 rounded-2xl bg-[#10B981] hover:bg-[#059669] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition shadow-sm"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{t("approve_continue")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (approval.recommended_counter && !showCounterInput) {
                      setCounterNote(approval.recommended_counter);
                    }
                    setShowCounterInput((s) => !s);
                  }}
                  className="py-3.5 px-3 rounded-2xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition shadow-sm"
                >
                  <MessageSquareReply className="w-4 h-4 shrink-0" />
                  <span>{t("counter_offer")}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDecision("decline")}
                  className="py-3.5 px-3 rounded-2xl bg-white hover:bg-[#F7F6F2] border-2 border-[#E6E4DD] text-[#52525B] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <X className="w-4 h-4 shrink-0" />
                  <span>{t("decline_wrap")}</span>
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
