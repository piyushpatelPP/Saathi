import React from "react";
import { CheckCircle2, Loader2, Circle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { DigitalSlot } from "../types";
import { useLang } from "../contexts/LangContext";

const SLOT_ICONS: Record<string, string> = {
  issue: "🔍",
  location: "📍",
  duration: "🕐",
  photo: "📷",
};

interface Props {
  slots: DigitalSlot[];
  askingSlot: string;
}

export function DigitalSlotTracker({ slots, askingSlot }: Props) {
  const { t } = useLang();
  if (slots.length === 0) return null;
  const labelFor = (slot: DigitalSlot) => {
    const key = `slot_${slot.id}`;
    const localized = t(key);
    return localized !== key ? localized : slot.label;
  };
  return (
    <div className="flex gap-2 flex-wrap justify-center px-2 py-2">
      {slots.map((slot) => {
        const isAsking = slot.id === askingSlot || slot.status === "asking";
        const isVerified = slot.status === "verified";
        return (
          <motion.div
            key={slot.id}
            layout
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium leading-relaxed transition-colors ${
              isVerified
                ? "bg-emerald-50/90 border-emerald-200 text-emerald-800"
                : isAsking
                  ? "bg-amber-50/90 border-amber-300 text-amber-800"
                  : "bg-white/70 border-[#E6E4DD] text-[#18181B]/55"
            }`}
          >
            <span>{SLOT_ICONS[slot.id] ?? "•"}</span>
            <span>{labelFor(slot)}</span>
            <AnimatePresence mode="wait">
              {isVerified ? (
                <motion.span key="check" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                </motion.span>
              ) : isAsking ? (
                <motion.span key="spin" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin" />
                </motion.span>
              ) : (
                <motion.span key="circle" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <Circle className="w-3.5 h-3.5" />
                </motion.span>
              )}
            </AnimatePresence>
            {isVerified && slot.value && (
              <span className="text-emerald-700 max-w-[120px] truncate font-semibold">
                {slot.value}
              </span>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
