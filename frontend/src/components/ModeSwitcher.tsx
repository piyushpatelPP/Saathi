import React from "react";
import { motion } from "framer-motion";
import { MessageCircle, Landmark } from "lucide-react";
import type { AppMode } from "../types";
import { useLang } from "../contexts/LangContext";

interface ModeSwitcherProps {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
}

export function ModeSwitcher({ mode, onChange }: ModeSwitcherProps) {
  const { t } = useLang();

  return (
    <div className="flex justify-center px-4 py-2.5 relative z-10">
      <div className="relative flex gap-1 bg-white/80 backdrop-blur-sm border border-[#E6E4DD] rounded-2xl p-1 shadow-sm">
        {(["talk", "digital"] as AppMode[]).map((m) => {
          const active = mode === m;
          return (
            <button
              key={m}
              type="button"
              onClick={() => onChange(m)}
              className="relative z-10 flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors duration-200 cursor-pointer"
              style={{ color: active ? "#fff" : "#18181B" }}
            >
              {active && (
                <motion.div
                  layoutId="mode-pill"
                  className="absolute inset-0 rounded-xl shadow-sm"
                  style={{ backgroundColor: "#E05A2B" }}
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              <span className="relative flex items-center gap-1.5">
                {m === "talk" ? (
                  <MessageCircle className="w-4 h-4" />
                ) : (
                  <Landmark className="w-4 h-4" />
                )}
                {m === "talk" ? t("talk_to_local") : t("do_digital_task")}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
