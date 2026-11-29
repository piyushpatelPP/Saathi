import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Volume2,
  Mic,
  MicOff,
  Send,
  AlertTriangle,
  Lightbulb,
  Droplets,
  Stethoscope,
  ShoppingBag,
} from "lucide-react";
import type { DigitalCategoryId } from "../types";
import { useLang } from "../contexts/LangContext";

const CATEGORIES: {
  id: DigitalCategoryId;
  labelKey: string;
  deptKey: string;
  Icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  cardTint: string;
  spanClass: string;
}[] = [
  {
    id: "pothole",
    labelKey: "road_pothole",
    deptKey: "road_dept",
    Icon: AlertTriangle,
    iconBg: "bg-orange-100/90",
    iconColor: "text-[#E05A2B]",
    cardTint: "hover:border-orange-300/80 hover:bg-orange-50/40",
    spanClass: "sm:col-span-2",
  },
  {
    id: "streetlight",
    labelKey: "streetlight",
    deptKey: "streetlight_dept",
    Icon: Lightbulb,
    iconBg: "bg-amber-100/90",
    iconColor: "text-amber-600",
    cardTint: "hover:border-amber-300/80 hover:bg-amber-50/40",
    spanClass: "sm:col-span-2",
  },
  {
    id: "water",
    labelKey: "water_issue",
    deptKey: "water_dept",
    Icon: Droplets,
    iconBg: "bg-sky-100/90",
    iconColor: "text-sky-600",
    cardTint: "hover:border-sky-300/80 hover:bg-sky-50/40",
    spanClass: "sm:col-span-2",
  },
  {
    id: "clinic",
    labelKey: "clinic_opd",
    deptKey: "clinic_dept",
    Icon: Stethoscope,
    iconBg: "bg-emerald-100/90",
    iconColor: "text-emerald-600",
    cardTint: "hover:border-emerald-300/80 hover:bg-emerald-50/40",
    spanClass: "sm:col-span-3",
  },
  {
    id: "ration",
    labelKey: "ration_bill",
    deptKey: "ration_dept",
    Icon: ShoppingBag,
    iconBg: "bg-violet-100/90",
    iconColor: "text-violet-600",
    cardTint: "hover:border-violet-300/80 hover:bg-violet-50/40",
    spanClass: "col-span-2 sm:col-span-3",
  },
];

const LANG_OPTIONS = [
  { code: "te-IN", label: "తెలుగు" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "kn-IN", label: "ಕನ್ನಡ" },
  { code: "en-IN", label: "English" },
];

interface Props {
  isListening: boolean;
  previewLang: string;
  frequencyBars?: number[];
  onStartListening: (categoryId?: string) => void;
  onStopListening: (text?: string) => void;
  onSpeakCategory: (id: string, lang: string) => void;
  onSetPreviewLang: (lang: string) => void;
}

export function DigitalCategoryGrid({
  isListening,
  previewLang,
  frequencyBars = [],
  onStartListening,
  onStopListening,
  onSpeakCategory,
  onSetPreviewLang,
}: Props) {
  const { t } = useLang();
  const [textDraft, setTextDraft] = useState("");

  const handleTextIntake = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textDraft.trim()) return;
    onStopListening(textDraft.trim());
    setTextDraft("");
  };

  return (
    <div className="flex flex-col items-center gap-6 w-full">
      {/* Hero heading + mic */}
      <div className="flex flex-col items-center gap-4 text-center">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#18181B]">
            {t("speak_in_your_lang")}
          </h1>
          <p className="text-xs sm:text-sm text-[#71717A] mt-1">
            {t("auto_detect_hint")}
          </p>
        </div>

        {/* Layered halo mic button */}
        <div className="relative flex items-center justify-center my-1">
          <motion.div
            animate={isListening ? { scale: [1, 1.09, 1] } : { scale: 1 }}
            transition={isListening ? { repeat: Infinity, duration: 1.5, ease: "easeInOut" } : undefined}
            className={`w-28 h-28 rounded-full flex items-center justify-center transition-colors ${
              isListening ? "bg-emerald-500/15" : "bg-[#E05A2B]/10"
            }`}
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.95 }}
              onClick={() => (isListening ? onStopListening() : onStartListening())}
              aria-label={isListening ? t("listening_tap_stop") : t("speak_in_your_lang")}
              className={`w-20 h-20 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                isListening
                  ? "bg-emerald-500 hover:bg-emerald-600 shadow-[0_10px_25px_rgba(16,185,129,0.34)]"
                  : "bg-[#E05A2B] hover:bg-[#cc4e22] shadow-[0_10px_25px_rgba(224,90,43,0.32)]"
              }`}
            >
              {isListening ? (
                <Mic className="w-8 h-8 text-white" />
              ) : (
                <Mic className="w-8 h-8 text-white" />
              )}
            </motion.button>
          </motion.div>
        </div>

        {isListening && frequencyBars.length > 0 && (
          <div className="flex items-center justify-center gap-1 h-6" aria-hidden="true">
            {frequencyBars.map((val, idx) => (
              <div
                key={idx}
                className="w-1 rounded-full bg-emerald-500 transition-all duration-75"
                style={{ height: `${Math.max(4, Math.round(val * 22))}px`, opacity: 0.45 + val * 0.55 }}
              />
            ))}
          </div>
        )}

        <span className="font-mono-tech text-[10px] tracking-[0.16em] uppercase text-[#71717A]">
          {isListening ? t("listening") : t("tap_mic_or_pick")}
        </span>

        {isListening && (
          <button
            type="button"
            onClick={() => onStopListening()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#18181B] text-white text-xs font-semibold hover:bg-zinc-800 transition cursor-pointer shadow-xs"
          >
            <MicOff className="w-3.5 h-3.5 text-[#E05A2B]" />
            {t("finish_speaking_btn")}
          </button>
        )}
      </div>

      {/* Audio preview language selector for the 🔊 buttons */}
      <div className="flex items-center gap-1 flex-wrap justify-center bg-[#F7F6F2] border border-[#E6E4DD] rounded-full p-1">
        <span className="text-[11px] font-medium text-[#71717A] pl-2.5 pr-1 flex items-center gap-1">
          <Volume2 className="w-3 h-3 text-[#E05A2B]" />
          {t("voice_label")}:
        </span>
        {LANG_OPTIONS.map((l) => (
          <button
            key={l.code}
            type="button"
            onClick={() => onSetPreviewLang(l.code)}
            className={`px-2.5 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              previewLang === l.code
                ? "bg-[#18181B] text-white shadow-2xs"
                : "text-[#52525B] hover:text-[#18181B]"
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>

      {/* Balanced 6-column bento grid (3 on top, 2 wide on bottom) */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 w-full">
        {CATEGORIES.map((cat, i) => {
          const Icon = cat.Icon;
          const catLabel = t(cat.labelKey);
          const deptLabel = t(cat.deptKey);
          return (
            <motion.div
              key={cat.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.035, duration: 0.2 }}
              className={`group relative bg-[#FAFAF8] border border-[#E6E4DD] rounded-2xl p-3.5 flex items-center gap-3 cursor-pointer select-none transition-all hover:shadow-sm ${cat.cardTint} ${cat.spanClass}`}
              onClick={() => onStartListening(cat.id)}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cat.iconBg}`}
              >
                <Icon className={`w-5 h-5 ${cat.iconColor}`} />
              </div>
              <div className="min-w-0 flex-1 pr-6">
                <p className="text-[13px] font-semibold text-[#18181B] truncate">
                  {catLabel}
                </p>
                <p className="text-[11px] text-[#71717A] truncate">{deptLabel}</p>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSpeakCategory(cat.id, previewLang);
                }}
                className="absolute top-2.5 right-2.5 p-1.5 rounded-full bg-white border border-[#E6E4DD] text-[#E05A2B] hover:bg-orange-50 transition cursor-pointer shadow-2xs"
                title={t("hear_category")}
                aria-label={`${t("hear_category")}: ${catLabel}`}
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </div>

      {/* Noisy-room keyboard fallback */}
      <form
        onSubmit={handleTextIntake}
        className="w-full flex items-center gap-2 bg-[#F7F6F2] border border-[#E6E4DD] rounded-2xl p-1.5 focus-within:bg-white focus-within:border-[#E05A2B] transition"
      >
        <input
          type="text"
          value={textDraft}
          onChange={(e) => setTextDraft(e.target.value)}
          placeholder={t("or_type")}
          className="min-w-0 flex-1 bg-transparent px-3 py-2 text-xs sm:text-sm text-[#18181B] placeholder:text-[#71717A] focus:outline-none"
        />
        <button
          type="submit"
          disabled={!textDraft.trim()}
          aria-label="Submit digital request text"
          className="shrink-0 p-2.5 rounded-xl bg-[#18181B] text-white disabled:opacity-35 hover:bg-zinc-800 transition cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
