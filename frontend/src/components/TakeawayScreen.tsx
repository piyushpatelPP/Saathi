import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  CheckCircle2,
  Copy,
  Lightbulb,
  MessageSquarePlus,
  Quote,
  RotateCcw,
  Send,
  Share2,
  Volume2,
} from "lucide-react";
import type { TakeawayData } from "../types";
import { useLang } from "../contexts/LangContext";

interface TakeawayScreenProps {
  takeaway: TakeawayData;
  isSpeaking: boolean;
  onReplay: () => void;
  onAskFollowup: (text: string) => void;
  onNewConversation: () => void;
}

export const TakeawayScreen: React.FC<TakeawayScreenProps> = ({
  takeaway,
  isSpeaking,
  onReplay,
  onAskFollowup,
  onNewConversation,
}) => {
  const { t } = useLang();
  const [showFollowup, setShowFollowup] = useState(false);
  const [followupText, setFollowupText] = useState("");
  const [copied, setCopied] = useState(false);
  const [openQuotes, setOpenQuotes] = useState<Record<number, boolean>>({});

  const handleFollowupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!followupText.trim()) return;
    onAskFollowup(followupText.trim());
    setFollowupText("");
    setShowFollowup(false);
  };

  const buildSummaryText = () => {
    const factsLines = takeaway.takeaway_facts.map((f) => `• ${f.label}: ${f.value}`).join("\n");
    return [
      takeaway.headline,
      "",
      takeaway.spoken_summary,
      ...(factsLines ? ["", factsLines] : []),
      ...(takeaway.action_advice ? ["", `Tip: ${takeaway.action_advice}`] : []),
    ].join("\n");
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildSummaryText());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard denied — fail quietly
    }
  };

  const handleShareSummary = async () => {
    const text = buildSummaryText();
    if (navigator.share) {
      try {
        await navigator.share({ title: takeaway.headline, text });
        return;
      } catch {
        // User cancelled or unsupported — fall back to copy
      }
    }
    await handleCopySummary();
  };

  return (
    <main className="w-full max-w-2xl mx-auto px-4 pt-4 pb-12 flex flex-col gap-4">
      <motion.section
        initial={{ opacity: 0, y: 16, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden bg-white border border-[#E6E4DD] rounded-[28px] p-6 sm:p-7 shadow-[0_12px_36px_rgba(24,24,27,0.06)] flex flex-col gap-5"
      >
        {/* Top subtle emerald accent bar */}
        <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-[#10B981]/60 via-[#10B981] to-emerald-400" />

        {/* Status & Utility Row */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-0.5">
          <div className="relative inline-flex items-center">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-full bg-emerald-400/35 success-ripple"
            />
            <span className="relative inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-200/90 text-emerald-800 text-xs font-bold tracking-wide">
              <CheckCircle2 className="w-4 h-4 text-[#10B981]" />
              {t("sorted_out")}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopySummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#E6E4DD] text-xs font-semibold text-[#18181B] cursor-pointer transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#10B981]" />
                  {t("copied_label")}
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#52525B]" />
                  {t("copy_btn")}
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleShareSummary}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#E6E4DD] text-xs font-semibold text-[#18181B] cursor-pointer transition"
            >
              <Share2 className="w-3.5 h-3.5 text-[#52525B]" />
              {t("share_summary")}
            </button>

            <button
              type="button"
              onClick={onReplay}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-semibold cursor-pointer transition ${
                isSpeaking
                  ? "bg-orange-50 border-orange-200 text-[#C2410C]"
                  : "bg-[#F7F6F2] hover:bg-[#ECEAE3] border-[#E6E4DD] text-[#18181B]"
              }`}
            >
              {isSpeaking ? (
                <div className="flex items-end gap-[2px] h-3.5" aria-hidden="true">
                  <span className="w-[2px] h-full bg-[#E05A2B] rounded-full wave-bar" />
                  <span className="w-[2px] h-full bg-[#E05A2B] rounded-full wave-bar" />
                  <span className="w-[2px] h-full bg-[#E05A2B] rounded-full wave-bar" />
                </div>
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-[#E05A2B]" />
              )}
              {isSpeaking ? t("playing_audio") : t("play_audio")}
            </button>
          </div>
        </div>

        {/* Headline & Editorial Blockquote Summary */}
        <div>
          <h2 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-[#18181B] leading-[1.2]">
            {takeaway.headline}
          </h2>
          <blockquote className="relative mt-3.5 bg-[#F7F6F2] border border-[#E6E4DD] rounded-2xl p-4 sm:p-5">
            <span
              aria-hidden="true"
              className="absolute top-2 left-3.5 font-serif text-3xl leading-none text-[#E05A2B]/35 select-none"
            >
              “
            </span>
            <p className="relative z-10 pl-4 text-[15px] text-[#27272A] leading-relaxed font-medium">
              {takeaway.spoken_summary}
            </p>
          </blockquote>
        </div>

        {/* Verified Takeaway Facts Grid */}
        {takeaway.takeaway_facts.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="font-mono-tech text-[10px] font-bold uppercase tracking-widest text-[#71717A] px-0.5">
              {t("verified_outcomes")}
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {takeaway.takeaway_facts.map((fact, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: idx * 0.05 }}
                  className={`rounded-2xl p-3.5 border ${
                    fact.highlight
                      ? "bg-white border-[#E6E4DD] border-l-4 border-l-[#E05A2B] shadow-[0_2px_10px_rgba(24,24,27,0.04)]"
                      : "bg-[#F7F6F2]/75 border-[#E6E4DD]"
                  }`}
                >
                  <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
                    {fact.label}
                  </div>
                  <div
                    className={`mt-1 leading-snug ${
                      fact.highlight
                        ? "text-[16px] font-extrabold text-[#18181B]"
                        : "text-sm font-bold text-[#27272A]"
                    }`}
                  >
                    {fact.value}
                  </div>
                  {fact.original_quote && (
                    <div className="mt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenQuotes((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#71717A] hover:text-[#E05A2B] transition cursor-pointer"
                      >
                        <Quote className="w-3 h-3" />
                        {openQuotes[idx] ? t("hide_quote") : t("verify_quote")}
                      </button>
                      {openQuotes[idx] && (
                        <p className="mt-1.5 text-xs text-[#52525B] bg-[#F7F6F2] border border-[#E6E4DD] rounded-xl px-2.5 py-1.5 italic leading-snug">
                          “{fact.original_quote}”
                        </p>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </div>
        )}

        {/* Action Advice */}
        {takeaway.action_advice && (
          <div className="flex items-start gap-3 bg-amber-50/80 border border-amber-200/80 rounded-2xl p-4 text-sm text-amber-950">
            <div className="w-7 h-7 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 mt-0.5">
              <Lightbulb className="w-4 h-4 text-[#D97706]" />
            </div>
            <span className="leading-relaxed font-medium">{takeaway.action_advice}</span>
          </div>
        )}

        {/* Receipt-style divider */}
        <div className="border-t border-dashed border-[#E6E4DD] my-0.5" />

        {/* Follow-up Input */}
        <AnimatePresence>
          {showFollowup && (
            <motion.form
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              onSubmit={handleFollowupSubmit}
              className="flex items-center gap-2 min-w-0 bg-[#F7F6F2] border border-[#E6E4DD] rounded-2xl p-1.5 focus-within:bg-white focus-within:border-[#E05A2B] transition"
            >
              <input
                type="text"
                value={followupText}
                onChange={(e) => setFollowupText(e.target.value)}
                placeholder={t("followup_placeholder")}
                className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm text-[#18181B] focus:outline-none"
                autoFocus
              />
              <button
                type="submit"
                disabled={!followupText.trim()}
                aria-label="Send follow-up question"
                className="shrink-0 p-2.5 rounded-xl bg-[#E05A2B] text-white disabled:opacity-35 cursor-pointer transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </motion.form>
          )}
        </AnimatePresence>

        {/* Bottom Actions */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            onClick={() => setShowFollowup((s) => !s)}
            className="sm:flex-1 py-3.5 px-4 rounded-2xl bg-[#F7F6F2] hover:bg-[#ECEAE3] border border-[#E6E4DD] text-[#18181B] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer transition"
          >
            <MessageSquarePlus className="w-4 h-4 text-[#E05A2B]" />
            {t("ask_followup")}
          </button>

          <button
            type="button"
            onClick={onNewConversation}
            className="sm:flex-[1.35] py-3.5 px-5 rounded-2xl bg-gradient-to-b from-[#27272A] to-[#18181B] hover:from-[#303036] hover:to-[#18181B] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-[0_6px_20px_rgba(24,24,27,0.18)] cursor-pointer transition"
          >
            <RotateCcw className="w-4 h-4" />
            {t("new_conversation")}
          </button>
        </div>
      </motion.section>
    </main>
  );
};
