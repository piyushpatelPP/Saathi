import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Loader2, Mic, MicOff, Volume2, X } from "lucide-react";
import type { AppLang } from "../i18n";
import { SUPPORTED_LANGS, useLang } from "../contexts/LangContext";
import { BACKEND_HTTP_BASE } from "../config";

interface Props {
  onSelect: (lang: AppLang) => void;
  onDismiss?: () => void;
}

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const WELCOME_GREETINGS: Record<AppLang, string> = {
  en: "Welcome to Saathi! Say or tap your language.",
  hi: "साथी में आपका स्वागत है! अपनी भाषा बोलें या छुएं।",
  te: "సాథికి స్వాగతం! మీ భాష మాట్లాడండి లేదా నొక్కండి.",
  ta: "சாத்திக்கு வரவேற்கிறோம்! உங்கள் மொழியில் பேசுங்கள் அல்லது தொடுங்கள்.",
  kn: "ಸಾಥಿಗೆ ಸ್ವಾಗತ! ನಿಮ್ಮ ಭಾಷೆ ಮಾತನಾಡಿ ಅಥವಾ ಮುಟ್ಟಿ.",
};

const LANG_KEYWORDS: Record<AppLang, string[]> = {
  en: ["english", "angrezi", "angreji", "inglish", "inglis", "speak in english", "english please"],
  hi: ["hindi", "hindee", "hindustani", "हिन्दी", "हिंदी", "indy", "indi", "inthi", "hindi mein", "hindi bolo"],
  te: ["telugu", "తెలుగు", "telgu", "telugoo", "telago", "delugu", "telugu lo", "తెలుగులో"],
  ta: ["tamil", "தமிழ்", "tamizh", "thamil", "tamel", "tomil", "tamil pesu", "தமிழில்"],
  kn: ["kannada", "ಕನ್ನಡ", "kanada", "kannad", "canada", "kanad", "kannada beku", "ಕನ್ನಡದಲ್ಲಿ"],
};

function matchLangFromText(raw: string): AppLang | null {
  const transcript = raw.toLowerCase().trim();
  if (!transcript) return null;

  for (const [langCode, kws] of Object.entries(LANG_KEYWORDS)) {
    if (kws.some((kw) => transcript.includes(kw.toLowerCase()))) {
      return langCode as AppLang;
    }
  }
  // Fallback native script detection when STT transcribes full phrase in target script
  if (/[\u0900-\u097F]/.test(raw)) return "hi";
  if (/[\u0C00-\u0C7F]/.test(raw)) return "te";
  if (/[\u0B80-\u0BFF]/.test(raw)) return "ta";
  if (/[\u0C80-\u0CFF]/.test(raw)) return "kn";
  return null;
}

function downsampleTo16kPcm(floatSamples: Float32Array, inputRate: number): Int16Array {
  if (inputRate === 16000) {
    const out = new Int16Array(floatSamples.length);
    for (let i = 0; i < floatSamples.length; i++) {
      const s = Math.max(-1, Math.min(1, floatSamples[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputRate / 16000;
  const outLen = Math.max(1, Math.round(floatSamples.length / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(floatSamples.length - 1, Math.round(i * ratio));
    const s = Math.max(-1, Math.min(1, floatSamples[idx]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

export function WelcomeLanguageModal({ onSelect, onDismiss }: Props) {
  const { t } = useLang();
  const [listening, setListening] = useState(false);
  const [detectingCloud, setDetectingCloud] = useState(false);
  const [heard, setHeard] = useState("");
  const [voiceHint, setVoiceHint] = useState("");

  const recRef = useRef<SpeechRecInstance | null>(null);
  const selectedRef = useRef(false);
  const unmountedRef = useRef(false);
  const listeningRef = useRef(false);

  // Cloud PCM fallback capture refs
  const cloudCtxRef = useRef<AudioContext | null>(null);
  const cloudStreamRef = useRef<MediaStream | null>(null);
  const cloudProcRef = useRef<ScriptProcessorNode | null>(null);
  const cloudChunksRef = useRef<Int16Array[]>([]);
  const cloudTimerRef = useRef<number | null>(null);

  const speakGreeting = useCallback((lang: AppLang, onDone?: () => void) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      onDone?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(WELCOME_GREETINGS[lang]);
      const meta = SUPPORTED_LANGS.find((l) => l.code === lang);
      if (meta) utt.lang = meta.bcp47;
      utt.rate = 1.02;
      let called = false;
      const doneOnce = () => {
        if (called) return;
        called = true;
        onDone?.();
      };
      utt.onend = doneOnce;
      utt.onerror = doneOnce;
      window.speechSynthesis.speak(utt);
      if (onDone) {
        window.setTimeout(doneOnce, 3200);
      }
    } catch {
      onDone?.();
    }
  }, []);

  const cleanupCloudCapture = useCallback(() => {
    if (cloudTimerRef.current) {
      window.clearTimeout(cloudTimerRef.current);
      cloudTimerRef.current = null;
    }
    if (cloudProcRef.current) {
      try {
        cloudProcRef.current.disconnect();
      } catch {
        // ignore
      }
      cloudProcRef.current = null;
    }
    if (cloudStreamRef.current) {
      for (const track of cloudStreamRef.current.getTracks()) {
        track.stop();
      }
      cloudStreamRef.current = null;
    }
    if (cloudCtxRef.current) {
      cloudCtxRef.current.close().catch(() => {});
      cloudCtxRef.current = null;
    }
  }, []);

  const stopListening = useCallback(
    (submitCloudIfAny = false) => {
      listeningRef.current = false;
      setListening(false);

      if (recRef.current) {
        try {
          recRef.current.stop();
        } catch {
          // ignore
        }
        recRef.current = null;
      }

      const chunks = cloudChunksRef.current;
      cloudChunksRef.current = [];
      cleanupCloudCapture();

      if (submitCloudIfAny && chunks.length > 0 && !selectedRef.current && !unmountedRef.current) {
        const totalSamples = chunks.reduce((acc, c) => acc + c.length, 0);
        if (totalSamples >= 2400) {
          const merged = new Int16Array(totalSamples);
          let offset = 0;
          for (const c of chunks) {
            merged.set(c, offset);
            offset += c.length;
          }
          setDetectingCloud(true);
          fetch(`${BACKEND_HTTP_BASE}/api/detect-language`, {
            method: "POST",
            headers: { "Content-Type": "application/octet-stream" },
            body: merged.buffer,
          })
            .then((r) => r.json())
            .then((res: { text?: string; lang?: AppLang | null }) => {
              if (unmountedRef.current || selectedRef.current) return;
              if (res.text) setHeard(res.text);
              const matched = res.lang || (res.text ? matchLangFromText(res.text) : null);
              if (matched) {
                selectedRef.current = true;
                onSelect(matched);
              } else {
                setVoiceHint("Say: English, Hindi, Telugu, Tamil, or Kannada");
              }
            })
            .catch(() => {
              if (!unmountedRef.current) {
                setVoiceHint("Tap a language card or try speaking again.");
              }
            })
            .finally(() => {
              if (!unmountedRef.current) setDetectingCloud(false);
            });
        }
      }
    },
    [cleanupCloudCapture, onSelect]
  );

  const handleChoose = useCallback(
    (lang: AppLang) => {
      if (selectedRef.current) return;
      selectedRef.current = true;
      stopListening(false);
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      onSelect(lang);
    },
    [onSelect, stopListening]
  );

  const startCloudCapture = useCallback(async () => {
    if (selectedRef.current || unmountedRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (selectedRef.current || unmountedRef.current || !listeningRef.current) {
        for (const tr of stream.getTracks()) tr.stop();
        return;
      }
      cloudStreamRef.current = stream;
      const ctx = new AudioContext({ sampleRate: 16000 });
      cloudCtxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      const source = ctx.createMediaStreamSource(stream);
      const proc = ctx.createScriptProcessor(4096, 1, 1);
      cloudProcRef.current = proc;
      cloudChunksRef.current = [];

      proc.onaudioprocess = (ev) => {
        if (!listeningRef.current || selectedRef.current) return;
        const input = ev.inputBuffer.getChannelData(0);
        cloudChunksRef.current.push(downsampleTo16kPcm(input, ctx.sampleRate));
      };

      const silent = ctx.createGain();
      silent.gain.value = 0;
      source.connect(proc);
      proc.connect(silent);
      silent.connect(ctx.destination);

      cloudTimerRef.current = window.setTimeout(() => {
        if (listeningRef.current && !selectedRef.current) {
          stopListening(true);
        }
      }, 3200);
    } catch {
      if (!recRef.current && !unmountedRef.current) {
        setListening(false);
        listeningRef.current = false;
        setVoiceHint("Microphone blocked — please allow mic permission or tap a language.");
      }
    }
  }, [stopListening]);

  const startListening = useCallback(
    (fromUserGesture = false) => {
      if (typeof window === "undefined" || selectedRef.current || unmountedRef.current) return;
      if (fromUserGesture && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }

      stopListening(false);
      setVoiceHint("");
      setHeard("");
      listeningRef.current = true;
      setListening(true);

      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecInstance;
        webkitSpeechRecognition?: new () => SpeechRecInstance;
      };
      const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (Ctor) {
        try {
          const rec = new Ctor();
          rec.lang = "en-IN";
          rec.continuous = true;
          rec.interimResults = true;
          recRef.current = rec;

          rec.onresult = (e) => {
            const transcript = Array.from(e.results)
              .map((r) => r[0]?.transcript ?? "")
              .join(" ")
              .trim();
            if (!transcript) return;
            setHeard(transcript);
            const matched = matchLangFromText(transcript);
            if (matched) {
              handleChoose(matched);
            }
          };

          rec.onerror = (ev) => {
            recRef.current = null;
            if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
              listeningRef.current = false;
              setListening(false);
              setVoiceHint("Allow mic permission or tap a language card.");
            }
          };

          rec.onend = () => {
            recRef.current = null;
          };

          rec.start();
        } catch {
          recRef.current = null;
        }
      }

      // On user mic tap (or when browser lacks SpeechRecognition), also capture PCM for Cloud STT fallback
      if (fromUserGesture || !Ctor) {
        void startCloudCapture();
      } else {
        // If auto-opened with pre-granted mic, ensure listening stays alive or falls back smoothly
        window.setTimeout(() => {
          if (listeningRef.current && !recRef.current && !selectedRef.current && !unmountedRef.current) {
            setListening(false);
            listeningRef.current = false;
          }
        }, 4500);
      }
    },
    [handleChoose, startCloudCapture, stopListening]
  );

  useEffect(() => {
    unmountedRef.current = false;
    const speakTimer = window.setTimeout(() => {
      speakGreeting("en", () => {
        if (!unmountedRef.current && !selectedRef.current) {
          startListening(false);
        }
      });
    }, 300);

    return () => {
      unmountedRef.current = true;
      window.clearTimeout(speakTimer);
      stopListening(false);
    };
  }, [speakGreeting, startListening, stopListening]);

  return (
    <div
      className="fixed inset-0 bg-black/45 backdrop-blur-sm z-[60] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Choose your language"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative bg-white border border-[#E6E4DD] rounded-[28px] shadow-2xl w-full max-w-md p-6 flex flex-col items-center gap-4"
      >
        {onDismiss && (
          <button
            type="button"
            onClick={() => {
              stopListening(false);
              onDismiss();
            }}
            aria-label="Close language overlay"
            className="absolute top-4 right-4 p-2 rounded-full bg-[#F7F6F2] hover:bg-[#ECEAE3] text-[#52525B] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}

        {/* Logo */}
        <div className="flex items-center gap-1 pt-1">
          <span className="font-extrabold tracking-tight text-2xl text-[#18181B]">saathi</span>
          <span className="inline-block w-2 h-2 rounded-full bg-[#E05A2B] mb-2" />
        </div>

        <div className="text-center">
          <h2 className="text-lg font-extrabold text-[#18181B]">{t("welcome_title")}</h2>
          <p className="text-xs text-[#52525B] mt-1 leading-relaxed">
            Choose Your Language · अपनी भाषा चुनें · మీ భాషను ఎంచుకోండి
          </p>
        </div>

        {/* High-contrast tappable language cards with speaker preview */}
        <div className="grid grid-cols-1 gap-2 w-full">
          {SUPPORTED_LANGS.map((lang) => (
            <div
              key={lang.code}
              role="button"
              tabIndex={0}
              onClick={() => handleChoose(lang.code)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleChoose(lang.code);
                }
              }}
              className="flex items-center justify-between w-full px-4 py-3 rounded-2xl border-2 border-[#E6E4DD] bg-[#F7F6F2] hover:border-[#E05A2B] hover:bg-orange-50/70 transition cursor-pointer group outline-none focus:border-[#E05A2B]"
            >
              <div className="flex items-center gap-3">
                <span className="text-base font-bold text-[#18181B]">{lang.native}</span>
                <span className="text-xs font-medium text-[#71717A]">{lang.label}</span>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  speakGreeting(lang.code);
                }}
                className="p-2 rounded-full bg-white border border-[#E6E4DD] text-[#E05A2B] hover:bg-orange-50 transition cursor-pointer shadow-2xs"
                aria-label={`Listen to ${lang.label}`}
                title={`Listen in ${lang.label}`}
              >
                <Volume2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        {/* Voice selection mic */}
        <div className="flex flex-col items-center gap-2 pt-1">
          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => (listening ? stopListening(true) : startListening(true))}
            disabled={detectingCloud}
            aria-label={listening ? "Stop voice detection" : "Speak your language"}
            className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition cursor-pointer disabled:opacity-70 ${
              listening
                ? "bg-red-500 shadow-red-200 animate-pulse"
                : "bg-[#E05A2B] hover:bg-[#cc4e22] shadow-orange-200"
            }`}
          >
            {detectingCloud ? (
              <Loader2 className="w-6 h-6 text-white animate-spin" />
            ) : listening ? (
              <MicOff className="w-6 h-6 text-white" />
            ) : (
              <Mic className="w-6 h-6 text-white" />
            )}
          </motion.button>
          <p className="text-xs text-[#52525B] font-medium text-center">
            {detectingCloud
              ? t("thinking")
              : listening
                ? t("listening_lang")
                : t("choose_lang_prompt")}
          </p>
          {heard && <p className="text-[11px] text-[#E05A2B] font-mono">“{heard}”</p>}
          {voiceHint && <p className="text-[11px] text-amber-700 font-medium text-center">{voiceHint}</p>}
        </div>
      </motion.div>
    </div>
  );
}
