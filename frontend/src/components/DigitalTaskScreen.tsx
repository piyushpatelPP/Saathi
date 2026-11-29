import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Mic, MicOff, Loader2, Send, Image as ImageIcon, MapPin } from "lucide-react";
import type {
  DigitalGpsData,
  DigitalTaskStatus,
  DigitalSlot,
  DigitalPortalField,
  DigitalReceipt,
  DigitalTranscriptEntry,
} from "../types";
import { DigitalCategoryGrid } from "./DigitalCategoryGrid";
import { DigitalSlotTracker } from "./DigitalSlotTracker";
import { DigitalPortalFillPanel } from "./DigitalPortalFillPanel";
import { DigitalReceiptCard } from "./DigitalReceiptCard";
import { useLang } from "../contexts/LangContext";

interface Props {
  digitalStatus: DigitalTaskStatus;
  detectedLang: string;
  digitalCategoryId: string;
  digitalSlots: DigitalSlot[];
  digitalHistory: DigitalTranscriptEntry[];
  digitalAskingSlot: string;
  digitalPortalFields: DigitalPortalField[];
  digitalReceipt: DigitalReceipt | null;
  digitalCurrentQuestion: string;
  digitalPreviewLang: string;
  digitalGps: DigitalGpsData | null;
  digitalPhotoDataUrl: string | null;
  digitalAwaitingPhoto: boolean;
  digitalOpenPhotoPickerTick: number;
  frequencyBars: number[];
  onStartListening: (categoryId?: string) => void;
  onStopListening: (text?: string) => void;
  onStartSlotVoice: () => void;
  onSendSlotReply: (text: string) => void;
  onUploadPhoto: (file: File) => void;
  onUpdateLandmark: (landmark: string) => void;
  onCaptureGps: () => void;
  onSubmitNow: () => void;
  onSpeakCategory: (id: string, lang: string) => void;
  onReplayConfirmation: () => void;
  onResetDigital: () => void;
  onSetPreviewLang: (lang: string) => void;
}

const STATUS_KEY: Record<DigitalTaskStatus, string> = {
  DIGITAL_IDLE: "choose_category",
  DIGITAL_LISTENING: "listening",
  DIGITAL_THINKING: "thinking",
  DIGITAL_SPEAKING: "speaking",
  DIGITAL_QUESTIONING: "answer_questioning",
  DIGITAL_PORTAL_FILLING: "filling_portal",
  DIGITAL_RECEIPT_READY: "filed_successfully",
};

export function DigitalTaskScreen({
  digitalStatus,
  detectedLang,
  digitalSlots,
  digitalHistory,
  digitalAskingSlot,
  digitalPortalFields,
  digitalReceipt,
  digitalCurrentQuestion,
  digitalPreviewLang,
  digitalGps,
  digitalPhotoDataUrl,
  digitalAwaitingPhoto,
  digitalOpenPhotoPickerTick,
  frequencyBars,
  onStartListening,
  onStopListening,
  onStartSlotVoice,
  onSendSlotReply,
  onUploadPhoto,
  onUpdateLandmark,
  onCaptureGps,
  onSubmitNow,
  onSpeakCategory,
  onReplayConfirmation,
  onResetDigital,
  onSetPreviewLang,
}: Props) {
  const { t } = useLang();
  const [replyText, setReplyText] = useState("");
  const [landmarkInput, setLandmarkInput] = useState("");
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const lastHandledPickerTickRef = React.useRef<number>(digitalOpenPhotoPickerTick);

  useEffect(() => {
    if (digitalGps?.label) {
      setLandmarkInput(digitalGps.label);
    }
  }, [digitalGps?.label]);

  useEffect(() => {
    // Only open File Manager on a NEW backend photo-upload transition while actively questioning
    if (
      digitalOpenPhotoPickerTick > lastHandledPickerTickRef.current &&
      digitalStatus === "DIGITAL_QUESTIONING" &&
      digitalAwaitingPhoto
    ) {
      lastHandledPickerTickRef.current = digitalOpenPhotoPickerTick;
      const timer = window.setTimeout(() => {
        try {
          fileInputRef.current?.click();
        } catch {
          // Browser may block async click; highlighted File Manager button stays visible
        }
      }, 150);
      return () => window.clearTimeout(timer);
    }
    if (digitalOpenPhotoPickerTick === 0) {
      lastHandledPickerTickRef.current = 0;
    }
  }, [digitalOpenPhotoPickerTick, digitalStatus, digitalAwaitingPhoto]);

  const isListening = digitalStatus === "DIGITAL_LISTENING";
  const isThinking = digitalStatus === "DIGITAL_THINKING" || digitalStatus === "DIGITAL_SPEAKING";
  const isQuestioning = digitalStatus === "DIGITAL_QUESTIONING";
  const isPortalFilling = digitalStatus === "DIGITAL_PORTAL_FILLING";
  const isReceiptReady = digitalStatus === "DIGITAL_RECEIPT_READY";
  const isIdle = digitalStatus === "DIGITAL_IDLE";
  const showPhotoHighlight = (digitalAskingSlot === "photo" || digitalAwaitingPhoto) && !digitalPhotoDataUrl;

  const handleSendReply = () => {
    if (!replyText.trim()) return;
    onSendSlotReply(replyText.trim());
    setReplyText("");
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadPhoto(file);
    e.target.value = "";
  };

  const handleLandmarkBlur = () => {
    if (landmarkInput.trim() && landmarkInput.trim() !== (digitalGps?.label ?? "")) {
      onUpdateLandmark(landmarkInput.trim());
    }
  };

  return (
    <div className="flex flex-col items-center w-full max-w-2xl mx-auto px-4 pb-10 gap-4 mt-1">
      {/* Main elevated card matching Talk to Local */}
      <div className="w-full bg-white/92 backdrop-blur-md border border-[#E6E4DD] rounded-[28px] shadow-[0_10px_34px_rgba(24,24,27,0.06)] p-5 sm:p-7 flex flex-col items-center gap-4">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePhotoChange}
        />
        {/* Status pill */}
        <div className="flex items-center gap-2 bg-[#F7F6F2] border border-[#E6E4DD] rounded-full px-3.5 py-1 flex-wrap justify-center">
          {(isThinking || isPortalFilling) && (
            <Loader2 className="w-3.5 h-3.5 text-[#E05A2B] animate-spin" />
          )}
          <span className="text-xs text-[#52525B] font-medium">
            {t(STATUS_KEY[digitalStatus])}
          </span>
          {!isIdle && detectedLang && (
            <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full bg-orange-50 text-[#E05A2B] border border-orange-200">
              {detectedLang}
            </span>
          )}
          {digitalGps && !isIdle && !isReceiptReady && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              <MapPin className="w-2.5 h-2.5" />
              {t("gps_captured")}
            </span>
          )}
        </div>

        {/* Main content area */}
        <AnimatePresence mode="wait">
          {(isIdle || (isListening && digitalSlots.length === 0)) && (
            <motion.div
              key="idle"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full"
            >
              <DigitalCategoryGrid
                isListening={isListening}
                previewLang={digitalPreviewLang}
                frequencyBars={frequencyBars}
                onStartListening={onStartListening}
                onStopListening={onStopListening}
                onSpeakCategory={onSpeakCategory}
                onSetPreviewLang={onSetPreviewLang}
              />
            </motion.div>
          )}

          {isListening && digitalSlots.length > 0 && (
            <motion.div
              key="listening"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-5 py-8 w-full"
            >
              {digitalSlots.length > 0 && (
                <DigitalSlotTracker slots={digitalSlots} askingSlot={digitalAskingSlot} />
              )}
              {digitalSlots.length > 0 && digitalCurrentQuestion && (
                <div className="bg-white/95 border border-[#E6E4DD] rounded-2xl px-5 py-3.5 max-w-md text-center shadow-sm">
                  <p className="text-sm font-semibold text-[#18181B]">{digitalCurrentQuestion}</p>
                </div>
              )}
              <motion.div
                animate={{ scale: [1, 1.07, 1] }}
                transition={{ repeat: Infinity, duration: 1.4, ease: "easeInOut" }}
                className="w-24 h-24 rounded-full bg-[#E05A2B] flex items-center justify-center shadow-lg shadow-orange-200 cursor-pointer"
                onClick={() => onStopListening()}
              >
                <Mic className="w-10 h-10 text-white" />
              </motion.div>
              {/* Live mic waveform */}
              <div className="flex items-center justify-center gap-1 h-8" aria-hidden="true">
                {frequencyBars.map((val, idx) => (
                  <div
                    key={idx}
                    className="w-1.5 rounded-full bg-[#E05A2B] transition-all duration-75"
                    style={{ height: `${Math.max(4, Math.round(val * 28))}px`, opacity: 0.45 + val * 0.55 }}
                  />
                ))}
              </div>
              <p className="text-sm text-[#18181B]/65 font-medium text-center">
                {t("speak_auto_pause")}
              </p>
              <div className="flex items-center gap-2 flex-wrap justify-center">
                <button
                  type="button"
                  onClick={() => onStopListening()}
                  className="px-4 py-2 rounded-xl border border-[#E6E4DD] bg-white text-sm font-medium hover:bg-zinc-50 transition cursor-pointer shadow-xs"
                >
                  <MicOff className="w-4 h-4 inline mr-1.5 text-[#E05A2B]" />
                  {t("done_speaking")}
                </button>
                {digitalSlots.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3.5 py-2 rounded-xl border border-[#E6E4DD] bg-white text-sm font-medium hover:bg-zinc-50 transition cursor-pointer shadow-xs"
                    >
                      <ImageIcon className="w-4 h-4 inline mr-1.5 text-[#18181B]/70" />
                      {t("attach_photo")}
                    </button>
                    <button
                      type="button"
                      onClick={onSubmitNow}
                      className="px-3.5 py-2 rounded-xl bg-[#18181B] text-white text-sm font-medium hover:bg-zinc-800 transition cursor-pointer shadow-xs"
                    >
                      {t("submit_now_btn")}
                    </button>
                  </>
                )}
              </div>
            </motion.div>
          )}

          {isThinking && (
            <motion.div
              key="thinking"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center gap-4 py-8 w-full"
            >
              {digitalSlots.length > 0 && (
                <DigitalSlotTracker slots={digitalSlots} askingSlot={digitalAskingSlot} />
              )}
              <div className="flex gap-1.5">
                {[0, 1, 2].map((i) => (
                  <motion.div
                    key={i}
                    className="w-2.5 h-2.5 rounded-full bg-[#E05A2B]"
                    animate={{ y: [0, -8, 0] }}
                    transition={{ repeat: Infinity, duration: 0.9, delay: i * 0.15 }}
                  />
                ))}
              </div>
              {digitalCurrentQuestion && (
                <div className="bg-white/90 border border-[#E6E4DD] rounded-2xl px-5 py-3.5 max-w-md text-center shadow-sm">
                  <p className="text-sm text-[#18181B] font-semibold">{digitalCurrentQuestion}</p>
                </div>
              )}
            </motion.div>
          )}

          {isQuestioning && (
            <motion.div
              key="questioning"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col gap-4 w-full"
            >
              <DigitalSlotTracker slots={digitalSlots} askingSlot={digitalAskingSlot} />

              {/* Auto-GPS & editable landmark pill */}
              <div className="flex items-center gap-2 bg-[#F7F6F2] border border-[#E6E4DD] rounded-xl px-3 py-2">
                <button
                  type="button"
                  onClick={onCaptureGps}
                  title={t("gps_label")}
                  className="shrink-0 p-1 rounded-lg bg-white border border-[#E6E4DD] text-[#E05A2B] hover:bg-orange-50 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5" />
                </button>
                <input
                  type="text"
                  value={landmarkInput}
                  onChange={(e) => setLandmarkInput(e.target.value)}
                  onBlur={handleLandmarkBlur}
                  placeholder={t("landmark_placeholder")}
                  className="flex-1 bg-transparent text-xs text-[#18181B] placeholder:text-[#71717A] outline-none"
                />
                {digitalGps && (digitalGps.lat !== 0 || digitalGps.lng !== 0) && (
                  <span className="text-[10px] font-mono text-emerald-700 shrink-0">
                    {digitalGps.lat.toFixed(3)},{digitalGps.lng.toFixed(3)}
                  </span>
                )}
              </div>

              {digitalCurrentQuestion && (
                <div className="bg-white/95 border border-[#E6E4DD] rounded-2xl px-5 py-4 text-center shadow-sm">
                  <p className="text-base font-semibold text-[#18181B]">{digitalCurrentQuestion}</p>
                </div>
              )}

              {/* Highlighted File Manager picker card when on Photo step */}
              {showPhotoHighlight && (
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 bg-orange-50/90 border border-orange-200 rounded-2xl p-3.5 shadow-xs">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-5 py-3 rounded-xl bg-[#E05A2B] text-white text-sm font-semibold shadow-md shadow-orange-200 hover:bg-[#cc4e22] transition cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4" />
                    {t("choose_photo_files")}
                  </button>
                  <button
                    type="button"
                    onClick={onSubmitNow}
                    className="px-4 py-2.5 rounded-xl border border-[#E6E4DD] bg-white text-xs font-semibold text-[#18181B]/75 hover:bg-zinc-50 transition cursor-pointer"
                  >
                    {t("skip_photo_submit")}
                  </button>
                </div>
              )}

              {/* Primary Speak Answer button for non-readers */}
              <div className="flex justify-center">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  onClick={onStartSlotVoice}
                  className="flex items-center gap-2.5 px-6 py-3 rounded-full bg-[#E05A2B] text-white text-sm font-semibold shadow-md shadow-orange-200 hover:bg-[#cc4e22] transition cursor-pointer"
                >
                  <Mic className="w-4 h-4" />
                  {t("speak_your_answer")}
                </motion.button>
              </div>

              {/* Optional text + photo upload row */}
              <div className="flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSendReply()}
                  placeholder={t("or_type")}
                  className="flex-1 bg-white/85 border border-[#E6E4DD] rounded-xl px-4 py-2.5 text-sm text-[#18181B] placeholder-black/35 outline-none focus:border-[#E05A2B] transition"
                />
                <button
                  type="button"
                  onClick={handleSendReply}
                  disabled={!replyText.trim()}
                  aria-label="Send answer"
                  className="px-3.5 py-2.5 rounded-xl bg-[#18181B] text-white hover:bg-zinc-800 transition cursor-pointer disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-2.5 rounded-xl border border-[#E6E4DD] bg-white hover:bg-zinc-50 transition cursor-pointer"
                  title={t("attach_photo")}
                  aria-label={t("attach_photo")}
                >
                  <ImageIcon className="w-4 h-4 text-[#18181B]/70" />
                </button>
              </div>

              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={onSubmitNow}
                  className="text-xs font-medium text-[#E05A2B] hover:underline cursor-pointer"
                >
                  {t("submit_now")}
                </button>
              </div>
            </motion.div>
          )}

          {isPortalFilling && (
            <motion.div
              key="portal"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="w-full"
            >
              <DigitalSlotTracker slots={digitalSlots} askingSlot="" />
              <div className="mt-4">
                <DigitalPortalFillPanel fields={digitalPortalFields} />
              </div>
            </motion.div>
          )}

          {isReceiptReady && digitalReceipt && (
            <motion.div
              key="receipt"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="w-full"
            >
              <DigitalReceiptCard
                receipt={digitalReceipt}
                photoDataUrl={digitalPhotoDataUrl}
                onReplayConfirmation={onReplayConfirmation}
                onFileAnother={onResetDigital}
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Conversation history */}
        {digitalHistory.length > 0 && !isIdle && !isReceiptReady && (
          <div className="w-full border-t border-black/8 pt-3 flex flex-col gap-2 max-h-44 overflow-y-auto">
            {digitalHistory.map((entry) => (
              <div
                key={entry.id}
                className={`flex gap-2 items-start text-xs ${
                  entry.speaker === "user" ? "flex-row-reverse" : ""
                }`}
              >
                <span
                  className={`px-3 py-1.5 rounded-2xl max-w-[75%] ${
                    entry.speaker === "user"
                      ? "bg-[#E05A2B] text-white"
                      : "bg-[#F7F6F2] border border-[#E6E4DD] text-[#18181B]"
                  }`}
                >
                  {entry.text}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
