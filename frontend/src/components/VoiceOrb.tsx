import React from "react";
import { motion } from "framer-motion";
import { Mic, Square, Volume2 } from "lucide-react";
import type { TaskStatus } from "../types";

interface VoiceOrbProps {
  status: TaskStatus;
  audioLevel: number;
  frequencyBars: number[];
  onPress?: () => void;
  size?: "lg" | "sm";
}

const SYMMETRIC_BIN_ORDER = [14, 12, 10, 8, 6, 4, 2, 0, 1, 3, 5, 7, 9, 11, 13, 15];

export const VoiceOrb: React.FC<VoiceOrbProps> = ({
  status,
  audioLevel,
  frequencyBars,
  onPress,
  size = "lg",
}) => {
  const isBriefing = status === "BRIEFING";
  const isListeningLocal = status === "LISTENING_TO_LOCAL";
  const isSpeaking = status === "AGENT_SPEAKING";
  const isThinking = status === "THINKING" || status === "PARSING_BRIEF" || status === "WRAPPING_UP";
  const isActiveVoice = isBriefing || isListeningLocal || isSpeaking;

  const isLg = size === "lg";
  const coreSize = isLg ? "w-28 h-28" : "w-14 h-14";
  const ring1Size = isLg ? "w-36 h-36" : "w-20 h-20";
  const ring2Size = isLg ? "w-44 h-44" : "w-24 h-24";
  const ring3Size = isLg ? "w-52 h-52" : "w-28 h-28";
  const iconSize = isLg ? "w-9 h-9" : "w-5 h-5";

  const coreBg = isListeningLocal
    ? "bg-gradient-to-b from-[#14C98E] to-[#0D9468]"
    : isSpeaking || isBriefing
      ? "bg-gradient-to-b from-[#EE683A] to-[#C9481C]"
      : isThinking
        ? "bg-gradient-to-b from-[#27272A] to-[#18181B]"
        : "bg-gradient-to-b from-[#EE683A] to-[#D44F22] hover:from-[#F07144] hover:to-[#E05A2B]";

  const coreShadow = isListeningLocal
    ? "shadow-[0_18px_48px_rgba(16,185,129,0.42)]"
    : isSpeaking || isBriefing
      ? "shadow-[0_18px_48px_rgba(224,90,43,0.45)]"
      : isThinking
        ? "shadow-[0_14px_34px_rgba(24,24,27,0.28)]"
        : "shadow-[0_14px_36px_rgba(224,90,43,0.28)]";

  const ringColor = isListeningLocal
    ? "rgba(16, 185, 129,"
    : isThinking
      ? "rgba(217, 119, 6,"
      : "rgba(224, 90, 43,";

  const scalePulse = 1 + Math.min(0.32, audioLevel * 0.3);

  const handlePress = () => {
    if (!onPress || isThinking) return;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(25);
    }
    onPress();
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative flex items-center justify-center">
        {/* Outermost sonar / orbital hairline ring */}
        {isActiveVoice ? (
          <motion.div
            animate={{
              scale: [1, 1.22, 1],
              opacity: [0.22, 0, 0.22],
            }}
            transition={{
              duration: isSpeaking ? 1.5 : 2.2,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.35,
            }}
            className={`absolute rounded-full pointer-events-none border ${ring3Size}`}
            style={{
              backgroundColor: `${ringColor}0.08)`,
              borderColor: `${ringColor}0.22)`,
            }}
          />
        ) : (
          isLg && (
            <div
              className={`absolute rounded-full pointer-events-none border border-dashed ${ring3Size} opacity-45`}
              style={{ borderColor: `${ringColor}0.25)` }}
            />
          )
        )}

        {/* Middle sonar ring */}
        {isActiveVoice && (
          <motion.div
            animate={{
              scale: [1, 1.15, 1],
              opacity: [0.3, 0.04, 0.3],
            }}
            transition={{
              duration: isSpeaking ? 1.25 : 1.75,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.15,
            }}
            className={`absolute rounded-full pointer-events-none ${ring2Size}`}
            style={{ backgroundColor: `${ringColor}0.14)` }}
          />
        )}

        {/* Inner acoustic ring */}
        <motion.div
          animate={
            isActiveVoice
              ? { scale: scalePulse, opacity: 1 }
              : isThinking
                ? { scale: [1, 1.06, 1], opacity: [0.45, 0.78, 0.45] }
                : { scale: [1, 1.045, 1], opacity: [0.32, 0.54, 0.32] }
          }
          transition={
            isActiveVoice
              ? { type: "spring", stiffness: 280, damping: 18 }
              : { duration: isThinking ? 1.4 : 3.0, repeat: Infinity, ease: "easeInOut" }
          }
          className={`absolute rounded-full pointer-events-none border ${ring1Size}`}
          style={{
            backgroundColor: `${ringColor}${isActiveVoice ? "0.18)" : "0.11)"}`,
            borderColor: `${ringColor}${isThinking ? "0.35)" : "0.20)"}`,
          }}
        />

        {/* Core sculpted orb */}
        <motion.button
          type="button"
          whileHover={!isThinking && onPress ? { scale: 1.04 } : undefined}
          whileTap={!isThinking && onPress ? { scale: 0.93 } : undefined}
          transition={{ type: "spring", stiffness: 420, damping: 22 }}
          onClick={handlePress}
          disabled={!onPress || isThinking}
          aria-label={isBriefing ? "Finish speaking" : "Tap to speak"}
          className={`relative z-10 ${coreSize} rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default text-white ring-1 ring-inset ring-white/25 ${coreBg} ${coreShadow} ${
            isListeningLocal ? "glow-pulse-green" : isActiveVoice ? "glow-pulse-orange" : ""
          }`}
        >
          {isThinking ? (
            <div className="flex items-center gap-1.5" aria-label="Thinking">
              <span className="w-2 h-2 rounded-full bg-amber-300 typing-dot" />
              <span className="w-2 h-2 rounded-full bg-amber-300 typing-dot" />
              <span className="w-2 h-2 rounded-full bg-amber-300 typing-dot" />
            </div>
          ) : isBriefing ? (
            <Square className={`${iconSize} fill-current`} />
          ) : isSpeaking ? (
            <Volume2 className={iconSize} />
          ) : (
            <Mic className={iconSize} />
          )}
        </motion.button>
      </div>

      {/* Symmetrical center-weighted equalizer bars (lg size only) */}
      {isLg && (
        <div className="flex items-center justify-center gap-[3.5px] h-9 px-4" aria-hidden="true">
          {SYMMETRIC_BIN_ORDER.map((binIdx, idx) => {
            const val = frequencyBars[binIdx] ?? 0.08;
            const barH = isActiveVoice
              ? Math.max(5, Math.round(val * 34))
              : isThinking
                ? 8
                : 4;
            const barColor = isListeningLocal
              ? "bg-[#10B981]"
              : isSpeaking || isBriefing
                ? "bg-[#E05A2B]"
                : isThinking
                  ? "bg-[#D97706]/65"
                  : "bg-[#D6D3CB]";
            return (
              <motion.span
                key={idx}
                animate={{
                  height: barH,
                  opacity: isActiveVoice ? 0.95 : isThinking ? 0.75 : 0.65,
                }}
                transition={{ type: "spring", stiffness: 400, damping: 24 }}
                className={`w-[3px] rounded-full ${barColor}`}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};
