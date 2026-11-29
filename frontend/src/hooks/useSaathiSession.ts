import { useCallback, useEffect, useRef, useState } from "react";
import type { MicVAD } from "@ricky0123/vad-web";
import type {
  ApprovalContext,
  BriefData,
  ChecklistItem,
  DigitalGpsData,
  DigitalPortalField,
  DigitalReceipt,
  DigitalSlot,
  DigitalTaskStatus,
  DigitalTranscriptEntry,
  LanguageOption,
  NativeBanner,
  ProviderCapabilities,
  SttMode,
  TakeawayData,
  TaskStatus,
  TranscriptEntry,
  TtsMode,
} from "../types";

export const SOURCE_LANGUAGES: LanguageOption[] = [
  { code: "en-IN", label: "English", native: "English" },
  { code: "hi-IN", label: "Hindi", native: "हिन्दी" },
  { code: "te-IN", label: "Telugu", native: "తెలుగు" },
  { code: "ta-IN", label: "Tamil", native: "தமிழ்" },
  { code: "kn-IN", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "pa-IN", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "doi-IN", label: "Dogri", native: "डोगरी" },
  { code: "gu-IN", label: "Gujarati", native: "ગુજરાતી" },
  { code: "ur-IN", label: "Urdu", native: "اردو" },
];

export const TARGET_LANGUAGES: LanguageOption[] = [
  { code: "te-IN", label: "Telugu", native: "తెలుగు" },
  { code: "ta-IN", label: "Tamil", native: "தமிழ்" },
  { code: "kn-IN", label: "Kannada", native: "ಕನ್ನಡ" },
  { code: "hi-IN", label: "Hindi", native: "हिन्दी" },
  { code: "en-IN", label: "English", native: "English" },
  { code: "bn-IN", label: "Bengali", native: "বাংলা" },
  { code: "mr-IN", label: "Marathi", native: "मराठी" },
  { code: "pa-IN", label: "Punjabi", native: "ਪੰਜਾਬੀ" },
  { code: "doi-IN", label: "Dogri", native: "डोगरी" },
  { code: "gu-IN", label: "Gujarati", native: "ગુજરાતી" },
  { code: "ur-IN", label: "Urdu", native: "اردو" },
];

const DEFAULT_BANNERS: Record<string, NativeBanner> = {
  "en-IN": {
    native: "Hello! I'm speaking on my friend's behalf.",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "te-IN": {
    native: "నమస్కారం! నేను నా స్నేహితుడి తరపున మాట్లాడుతున్నాను.",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "ta-IN": {
    native: "வணக்கம்! என் நண்பருக்காக நான் பேசுகிறேன்.",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "kn-IN": {
    native: "ನಮಸ್ಕಾರ! ನಾನು ನನ್ನ ಸ್ನೇಹಿತರ ಪರವಾಗಿ ಮಾತನಾಡುತ್ತಿದ್ದೇನೆ.",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "bn-IN": {
    native: "নমস্কার! আমি আমার বন্ধুর হয়ে কথা বলছি।",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "mr-IN": {
    native: "नमस्कार! मी माझ्या मित्राच्या वतीने बोलत आहे.",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "hi-IN": {
    native: "नमस्ते! मैं अपने दोस्त की तरफ से बात कर रहा हूँ।",
    english: "Hello! I'm speaking on my friend's behalf.",
  },
  "pa-IN": {
    native: "ਓਏ ਯਾਰ, ਮੇਰੇ ਦੋਸਤ ਵੱਲੋਂ ਇੱਕ ਗੱਲ ਪੁੱਛਣੀ ਸੀ।",
    english: "Hey friend, need to ask something for my buddy.",
  },
  "doi-IN": {
    native: "भाई, मेरे दोस्त लई एक गल्ल पुच्छनी ऐ।",
    english: "Brother, need to ask for my friend.",
  },
  "gu-IN": {
    native: "ભાઈ, મારા મિત્ર માટે એક નાની વાત પૂછવી હતી.",
    english: "Hey, need to ask something quickly for my friend.",
  },
  "ur-IN": {
    native: "بھائی، اپنے دوست کے لیے ایک بات پوچھنی تھی۔",
    english: "Brother, need to ask something for my friend.",
  },
};

function makeSessionId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID().slice(0, 12);
  }
  return Math.random().toString(36).slice(2, 12);
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function useSaathiSession() {
  const [sessionId] = useState<string>(makeSessionId);
  const [connected, setConnected] = useState(false);

  const [providerMode, setProviderMode] = useState<string>("free");
  const [providerLabel, setProviderLabel] = useState<string>("Free Tier");
  const [providerDetail, setProviderDetail] = useState<string>("");
  const [sttMode, setSttMode] = useState<SttMode>("cloud");
  const [ttsMode, setTtsMode] = useState<TtsMode>("edge");
  const [hasSarvamKey, setHasSarvamKey] = useState<boolean>(false);
  const [hasFreeKeys, setHasFreeKeys] = useState<boolean>(false);

  const [status, setStatus] = useState<TaskStatus>("IDLE");
  const [statusDetail, setStatusDetail] = useState<string>("Ready");
  const [sourceLang, setSourceLangState] = useState<string>("en-IN");
  const [targetLang, setTargetLangState] = useState<string>("te-IN");
  const [banner, setBanner] = useState<NativeBanner>(DEFAULT_BANNERS["te-IN"]);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [errorToast, setErrorToast] = useState<string | null>(null);

  const [briefTranscript, setBriefTranscript] = useState<string>("");
  const [brief, setBrief] = useState<BriefData | null>(null);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [activeChecklistId, setActiveChecklistId] = useState<string | null>(null);
  const [activeProbingLabel, setActiveProbingLabel] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [pendingApproval, setPendingApproval] = useState<ApprovalContext | null>(null);
  const [takeaway, setTakeaway] = useState<TakeawayData | null>(null);

  const [micReady, setMicReady] = useState(false);
  const [vadMode, setVadMode] = useState<"silero" | "rms">("rms");
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [frequencyBars, setFrequencyBars] = useState<number[]>(new Array(16).fill(0.08));
  const [isCapturingUserVoice, setIsCapturingUserVoice] = useState(false);

  // Digital Task state
  const [digitalStatus, setDigitalStatus] = useState<DigitalTaskStatus>("DIGITAL_IDLE");
  const [detectedLang, setDetectedLang] = useState<string>("te-IN");
  const [digitalCategoryId, setDigitalCategoryId] = useState<string>("");
  const [digitalSlots, setDigitalSlots] = useState<DigitalSlot[]>([]);
  const [digitalHistory, setDigitalHistory] = useState<DigitalTranscriptEntry[]>([]);
  const [digitalAskingSlot, setDigitalAskingSlot] = useState<string>("");
  const [digitalPortalFields, setDigitalPortalFields] = useState<DigitalPortalField[]>([]);
  const [digitalReceipt, setDigitalReceipt] = useState<DigitalReceipt | null>(null);
  const [digitalCurrentQuestion, setDigitalCurrentQuestion] = useState<string>("");
  const [digitalPreviewLang, setDigitalPreviewLang] = useState<string>("te-IN");
  const [digitalGps, setDigitalGps] = useState<DigitalGpsData | null>(null);
  const [digitalPhotoDataUrl, setDigitalPhotoDataUrl] = useState<string | null>(null);
  const [digitalAwaitingPhoto, setDigitalAwaitingPhoto] = useState<boolean>(false);
  const [digitalOpenPhotoPickerTick, setDigitalOpenPhotoPickerTick] = useState<number>(0);
  const [micWarning, setMicWarning] = useState<"mic_unsupported" | "mic_denied" | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const statusRef = useRef<TaskStatus>("IDLE");
  const digitalStatusRef = useRef<DigitalTaskStatus>("DIGITAL_IDLE");
  const digitalAwaitingPhotoRef = useRef<boolean>(false);
  const digitalVoicePurposeRef = useRef<"intake" | "slot" | null>(null);
  const sttModeRef = useRef<SttMode>("cloud");
  const providerModeRef = useRef<string>("free");
  const sourceLangRef = useRef<string>("en-IN");
  const targetLangRef = useRef<string>("te-IN");
  const ttsPurposeRef = useRef<string>("proxy");

  const captureCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const filteredStreamRef = useRef<MediaStream | null>(null);
  const micAnalyserRef = useRef<AnalyserNode | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processedNodeRef = useRef<AudioNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const vadRef = useRef<MicVAD | null>(null);
  const webSpeechRef = useRef<SpeechRecognitionLike | null>(null);
  const ttsStartTsRef = useRef<number>(0);

  // Clean noise-gated VAD & pre-roll ring buffer
  const preRollRef = useRef<ArrayBuffer[]>([]);
  const vadSpeakingRef = useRef<boolean>(false);
  const capturingUserVoiceRef = useRef<boolean>(false);
  const voiceCapturePurposeRef = useRef<"decision" | "stepin" | null>(null);
  const userVoiceSpeechHeardRef = useRef<boolean>(false);
  const userVoiceAutoStopTimerRef = useRef<number | null>(null);
  const briefingSpeechHeardRef = useRef<boolean>(false);
  const briefingAutoStopTimerRef = useRef<number | null>(null);
  const localSpeechHeardRef = useRef<boolean>(false);
  const localAutoStopTimerRef = useRef<number | null>(null);
  const digitalSpeechHeardRef = useRef<boolean>(false);
  const digitalAutoStopTimerRef = useRef<number | null>(null);
  const providerExplicitlySwitchedRef = useRef<boolean>(false);

  // Playback refs
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const speakerAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaSourceRef = useRef<MediaSource | null>(null);
  const sourceBufferRef = useRef<SourceBuffer | null>(null);
  const mseQueueRef = useRef<Uint8Array[]>([]);
  const rawAudioChunksRef = useRef<Uint8Array[]>([]);
  const mseActiveRef = useRef<boolean>(false);
  const activeBufferSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const activeTurnIdRef = useRef<string | null>(null);
  const ttsEndedTurnIdRef = useRef<string | null>(null);
  const playbackDoneEmittedRef = useRef<string | null>(null);
  // Prevent self-listening loops during TTS & allow <100ms instant abort
  const ttsMicMutedRef = useRef<boolean>(false);
  const rearmTimerRef = useRef<number | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const turnTokenRef = useRef<number>(0);

  // RMS fallback state
  const rmsSpeakingRef = useRef(false);
  const rmsSpeechFramesRef = useRef(0);
  const rmsSilenceStartRef = useRef<number | null>(null);
  const useRmsFallbackRef = useRef(true);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    digitalStatusRef.current = digitalStatus;
  }, [digitalStatus]);

  useEffect(() => {
    sttModeRef.current = sttMode;
  }, [sttMode]);

  useEffect(() => {
    sourceLangRef.current = sourceLang;
  }, [sourceLang]);

  useEffect(() => {
    targetLangRef.current = targetLang;
  }, [targetLang]);

  useEffect(() => {
    providerModeRef.current = providerMode;
  }, [providerMode]);

  const applyCapabilities = useCallback(
    (provider?: string, caps?: Partial<ProviderCapabilities>) => {
      const nextProvider = caps?.provider || provider;
      if (nextProvider) {
        setProviderMode(String(nextProvider));
        providerModeRef.current = String(nextProvider);
      }
      if (caps?.label) setProviderLabel(String(caps.label));
      if (caps?.detail) setProviderDetail(String(caps.detail));
      if (caps?.stt_mode) {
        setSttMode(caps.stt_mode);
        sttModeRef.current = caps.stt_mode;
      }
      if (caps?.tts_mode) {
        setTtsMode(caps.tts_mode);
      }
    },
    []
  );

  const showError = useCallback((msg: string) => {
    setErrorToast(msg);
    setTimeout(() => {
      setErrorToast((curr) => (curr === msg ? null : curr));
    }, 6500);
  }, []);

  const sendJson = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const muteMicForTts = useCallback(() => {
    if (rearmTimerRef.current) {
      window.clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }
    ttsMicMutedRef.current = true;
    preRollRef.current = [];
    vadSpeakingRef.current = false;
    rmsSpeakingRef.current = false;
    rmsSpeechFramesRef.current = 0;
    rmsSilenceStartRef.current = null;
    if (webSpeechRef.current) {
      try {
        webSpeechRef.current.stop();
      } catch {
        // ignore
      }
      webSpeechRef.current = null;
    }
  }, []);

  const rearmMicAfterTts = useCallback(() => {
    const tokenAtEnd = turnTokenRef.current;
    if (rearmTimerRef.current) {
      window.clearTimeout(rearmTimerRef.current);
    }
    // 300ms post-playback cooldown so acoustic reverb never triggers self-listening
    rearmTimerRef.current = window.setTimeout(() => {
      rearmTimerRef.current = null;
      if (turnTokenRef.current !== tokenAtEnd) return;
      preRollRef.current = [];
      vadSpeakingRef.current = false;
      rmsSpeakingRef.current = false;
      rmsSpeechFramesRef.current = 0;
      rmsSilenceStartRef.current = null;
      ttsMicMutedRef.current = false;
    }, 300);
  }, []);

  const emitPlaybackDone = useCallback(
    (turnId: string | null) => {
      if (!turnId || playbackDoneEmittedRef.current === turnId) return;
      playbackDoneEmittedRef.current = turnId;
      sendJson({ type: "tts_playback_done", turn_id: turnId });
      rearmMicAfterTts();
    },
    [rearmMicAfterTts, sendJson]
  );

  const ensurePlaybackCtx = useCallback(() => {
    if (!playbackCtxRef.current) {
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      analyser.connect(ctx.destination);
      playbackCtxRef.current = ctx;
      speakerAnalyserRef.current = analyser;
    }
    if (playbackCtxRef.current.state === "suspended") {
      playbackCtxRef.current.resume().catch(() => {});
    }
    return playbackCtxRef.current;
  }, []);

  // Unlock AudioContext on very first user gesture so browser autoplay never blocks TTS
  useEffect(() => {
    const unlock = () => {
      try {
        ensurePlaybackCtx();
      } catch {
        // ignore
      }
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    window.addEventListener("touchstart", unlock, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("touchstart", unlock);
    };
  }, [ensurePlaybackCtx]);

  const playDecisionChime = useCallback(() => {
    try {
      const ctx = ensurePlaybackCtx();
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.001, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.11 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.11 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.3);
      });
    } catch {
      // Ignore audio chime failure
    }
  }, [ensurePlaybackCtx]);

  const browserSpeak = useCallback(
    (text: string, lang: string, turnId?: string) => {
      muteMicForTts();
      const tid = turnId || activeTurnIdRef.current;
      if (!text.trim() || typeof window === "undefined" || !("speechSynthesis" in window)) {
        emitPlaybackDone(tid);
        return;
      }
      let settled = false;
      let watchdog = 0;
      const done = () => {
        if (settled) return;
        settled = true;
        if (watchdog) window.clearTimeout(watchdog);
        emitPlaybackDone(tid);
      };
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        utter.rate = 1.1;
        utter.pitch = 1.0;
        const voices = window.speechSynthesis.getVoices();
        const match =
          voices.find((v) => v.lang === lang) ||
          voices.find((v) => v.lang.startsWith(lang.slice(0, 2))) ||
          null;
        if (match) utter.voice = match;
        utter.onend = done;
        utter.onerror = done;
        // Mandatory safety timeout guarantees playback resolves even if browser drops onend
        watchdog = window.setTimeout(done, Math.max(3000, text.length * 85));
        window.speechSynthesis.speak(utter);
      } catch {
        done();
      }
    },
    [emitPlaybackDone]
  );

  const flushPlayback = useCallback(() => {
    turnTokenRef.current += 1;
    if (rearmTimerRef.current) {
      window.clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    ttsMicMutedRef.current = false;
    activeTurnIdRef.current = null;
    ttsEndedTurnIdRef.current = null;
    mseQueueRef.current = [];
    rawAudioChunksRef.current = [];
    mseActiveRef.current = false;

    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    if (activeBufferSourceRef.current) {
      try {
        activeBufferSourceRef.current.onended = null;
        activeBufferSourceRef.current.stop();
        activeBufferSourceRef.current.disconnect();
      } catch {
        // already stopped
      }
      activeBufferSourceRef.current = null;
    }

    if (audioElRef.current) {
      try {
        audioElRef.current.onended = null;
        audioElRef.current.onerror = null;
        audioElRef.current.pause();
        const oldSrc = audioElRef.current.src;
        if (oldSrc && oldSrc.startsWith("blob:")) {
          URL.revokeObjectURL(oldSrc);
        }
      } catch {
        // ignore
      }
    }
    sourceBufferRef.current = null;
    mediaSourceRef.current = null;
  }, []);

  const playBufferedAudioFallback = useCallback(
    async (chunks: Uint8Array[], turnId: string) => {
      if (chunks.length === 0) {
        emitPlaybackDone(turnId);
        return;
      }
      try {
        const totalLen = chunks.reduce((sum, c) => sum + c.byteLength, 0);
        const merged = new Uint8Array(totalLen);
        let offset = 0;
        for (const c of chunks) {
          merged.set(c, offset);
          offset += c.byteLength;
        }
        const ctx = ensurePlaybackCtx();
        const decoded = await ctx.decodeAudioData(merged.buffer.slice(0));
        if (activeTurnIdRef.current !== turnId) return;
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        if (speakerAnalyserRef.current) {
          src.connect(speakerAnalyserRef.current);
        } else {
          src.connect(ctx.destination);
        }
        const safetyMs = Math.max(900, Math.round(decoded.duration * 1000) + 500);
        const timer = window.setTimeout(() => emitPlaybackDone(turnId), safetyMs);
        src.onended = () => {
          window.clearTimeout(timer);
          emitPlaybackDone(turnId);
        };
        activeBufferSourceRef.current = src;
        src.start(0);
      } catch (err) {
        console.warn("Audio fallback decode error:", err);
        emitPlaybackDone(turnId);
      }
    },
    [emitPlaybackDone, ensurePlaybackCtx]
  );

  const tryEndMseStream = useCallback((turnId: string) => {
    if (
      activeTurnIdRef.current !== turnId ||
      ttsEndedTurnIdRef.current !== turnId ||
      !mseActiveRef.current
    ) {
      return;
    }
    const ms = mediaSourceRef.current;
    const sb = sourceBufferRef.current;
    if (ms && ms.readyState === "open" && sb && !sb.updating && mseQueueRef.current.length === 0) {
      try {
        ms.endOfStream();
      } catch {
        // ignore if already ended
      }
      // Watchdog: if HTMLAudioElement stalls in Chrome after MSE reuse, seamlessly play buffered WebAudio
      window.setTimeout(() => {
        const el = audioElRef.current;
        if (
          activeTurnIdRef.current === turnId &&
          playbackDoneEmittedRef.current !== turnId &&
          mseActiveRef.current &&
          (!el || el.paused || el.readyState < 2)
        ) {
          mseActiveRef.current = false;
          try {
            el?.pause();
          } catch {
            // ignore
          }
          playBufferedAudioFallback(rawAudioChunksRef.current, turnId);
        }
      }, 650);
    }
  }, [playBufferedAudioFallback]);

  const pumpMseQueue = useCallback(() => {
    const sb = sourceBufferRef.current;
    if (!sb || sb.updating) return;
    if (mseQueueRef.current.length === 0) {
      if (activeTurnIdRef.current) {
        tryEndMseStream(activeTurnIdRef.current);
      }
      return;
    }
    const next = mseQueueRef.current.shift();
    if (!next) return;
    try {
      sb.appendBuffer(
        next.buffer.slice(next.byteOffset, next.byteOffset + next.byteLength) as ArrayBuffer
      );
    } catch {
      mseActiveRef.current = false;
    }
  }, [tryEndMseStream]);

  const beginTtsStream = useCallback(
    (turnId: string, purpose: string) => {
      flushPlayback();
      muteMicForTts();
      playbackDoneEmittedRef.current = null;
      activeTurnIdRef.current = turnId;
      ttsPurposeRef.current = purpose;
      ensurePlaybackCtx();

      const supportsMse =
        typeof MediaSource !== "undefined" && MediaSource.isTypeSupported("audio/mpeg");

      if (!supportsMse) {
        mseActiveRef.current = false;
        return;
      }

      try {
        const ms = new MediaSource();
        mediaSourceRef.current = ms;
        mseActiveRef.current = true;

        let el = audioElRef.current;
        if (!el) {
          el = new Audio();
          el.autoplay = true;
          audioElRef.current = el;
          try {
            const ctx = ensurePlaybackCtx();
            const mediaSrc = ctx.createMediaElementSource(el);
            if (speakerAnalyserRef.current) {
              mediaSrc.connect(speakerAnalyserRef.current);
            } else {
              mediaSrc.connect(ctx.destination);
            }
          } catch {
            // Direct audio playback fallback
          }
        }

        el.onended = () => {
          if (activeTurnIdRef.current === turnId) {
            emitPlaybackDone(turnId);
          }
        };
        el.onerror = () => {
          if (activeTurnIdRef.current === turnId) {
            mseActiveRef.current = false;
            if (ttsEndedTurnIdRef.current === turnId) {
              playBufferedAudioFallback(rawAudioChunksRef.current, turnId);
            }
          }
        };

        const objUrl = URL.createObjectURL(ms);
        el.src = objUrl;

        ms.addEventListener(
          "sourceopen",
          () => {
            if (activeTurnIdRef.current !== turnId) return;
            try {
              const sb = ms.addSourceBuffer("audio/mpeg");
              sourceBufferRef.current = sb;
              sb.addEventListener("updateend", () => {
                if (activeTurnIdRef.current !== turnId) return;
                if (el && el.paused && sb.buffered.length > 0) {
                  el.play().catch(() => {});
                }
                pumpMseQueue();
                tryEndMseStream(turnId);
              });
              pumpMseQueue();
              tryEndMseStream(turnId);
            } catch {
              mseActiveRef.current = false;
              if (ttsEndedTurnIdRef.current === turnId) {
                playBufferedAudioFallback(rawAudioChunksRef.current, turnId);
              }
            }
          },
          { once: true }
        );
      } catch {
        mseActiveRef.current = false;
      }
    },
    [emitPlaybackDone, ensurePlaybackCtx, flushPlayback, playBufferedAudioFallback, pumpMseQueue, tryEndMseStream]
  );

  const triggerBargeIn = useCallback(() => {
    if (fetchAbortRef.current) {
      fetchAbortRef.current.abort();
      fetchAbortRef.current = null;
    }
    if (rearmTimerRef.current) {
      window.clearTimeout(rearmTimerRef.current);
      rearmTimerRef.current = null;
    }
    ttsMicMutedRef.current = false;
    flushPlayback();
    sendJson({ type: "barge_in" });
  }, [flushPlayback, sendJson]);

  const stopWebSpeech = useCallback(() => {
    if (webSpeechRef.current) {
      try {
        webSpeechRef.current.stop();
      } catch {
        // ignore
      }
      webSpeechRef.current = null;
    }
  }, []);

  const startWebSpeech = useCallback(
    (lang: string, onResult: (text: string) => void, onEndWithoutResult?: () => void) => {
      const win = window as unknown as {
        SpeechRecognition?: new () => SpeechRecognitionLike;
        webkitSpeechRecognition?: new () => SpeechRecognitionLike;
      };
      const SpeechRecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechRecognitionCtor) {
        setMicWarning("mic_unsupported");
        onEndWithoutResult?.();
        return;
      }

      stopWebSpeech();
      let gotResult = false;
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      webSpeechRef.current = recognition;

      recognition.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript || "";
        webSpeechRef.current = null;
        if (transcript.trim()) {
          gotResult = true;
          onResult(transcript.trim());
        }
      };

      recognition.onerror = (event) => {
        webSpeechRef.current = null;
        if (event.error && event.error !== "no-speech" && event.error !== "aborted") {
          showError(`Browser mic error (${event.error}). Try typing below instead.`);
        }
      };

      recognition.onend = () => {
        webSpeechRef.current = null;
        if (!gotResult) {
          onEndWithoutResult?.();
        }
      };

      try {
        recognition.start();
      } catch {
        webSpeechRef.current = null;
        showError("Could not start browser microphone. Please type your request.");
        onEndWithoutResult?.();
      }
    },
    [showError, stopWebSpeech]
  );

  // Connect WebSocket (with keepalive ping, auto-reconnect, & StrictMode-safe cleanup) and fetch config
  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;
    let backoffMs = 600;

    fetch("/api/config")
      .then((r) => r.json())
      .then((cfg) => {
        if (cancelled) return;
        if (typeof cfg?.has_sarvam_key === "boolean") setHasSarvamKey(cfg.has_sarvam_key);
        setHasFreeKeys(Boolean(cfg?.has_groq_key || cfg?.has_gemini_key));
        applyCapabilities(cfg?.provider, cfg?.capabilities);
        if (cfg?.error) showError(cfg.error);
      })
      .catch(() => {});

    const connectWs = () => {
      if (cancelled) return;
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      const wsBase = import.meta.env.VITE_WS_URL || `${proto}://${window.location.host}`;
      const ws = new WebSocket(`${wsBase}/ws/session/${sessionId}`);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        backoffMs = 600;
        setConnected(true);
        ws.send(JSON.stringify({ type: "client_ready", playback_ack: true }));
        // Re-sync selected languages/provider if reconnecting
        if (providerExplicitlySwitchedRef.current) {
          ws.send(JSON.stringify({ type: "switch_provider", provider: providerModeRef.current }));
        }
        if (sourceLangRef.current !== "en-IN" || targetLangRef.current !== "te-IN") {
          ws.send(
            JSON.stringify({
              type: "set_languages",
              source_lang: sourceLangRef.current,
              target_lang: targetLangRef.current,
            })
          );
        }
        if (pingTimer) window.clearInterval(pingTimer);
        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: "ping" }));
          }
        }, 20000);
      };

      ws.onclose = () => {
        if (pingTimer) {
          window.clearInterval(pingTimer);
          pingTimer = null;
        }
        setConnected(false);
        if (!cancelled) {
          reconnectTimer = window.setTimeout(() => {
            backoffMs = Math.min(4000, backoffMs * 1.6);
            connectWs();
          }, backoffMs);
        }
      };

      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          const bytes = new Uint8Array(ev.data);
          rawAudioChunksRef.current.push(bytes);
          if (mseActiveRef.current) {
            mseQueueRef.current.push(bytes);
            pumpMseQueue();
          }
          return;
        }

        if (typeof ev.data !== "string") return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(ev.data);
        } catch {
          return;
        }

        const type = msg.type as string;
        if (type === "pong") return;
        if (type === "init") {
          if (typeof msg.has_sarvam === "boolean") setHasSarvamKey(msg.has_sarvam);
          if (typeof msg.has_free === "boolean") setHasFreeKeys(msg.has_free);
          applyCapabilities(
            msg.provider as string | undefined,
            msg.capabilities as Partial<ProviderCapabilities> | undefined
          );
        } else if (type === "provider_switched") {
          applyCapabilities(
            msg.provider as string | undefined,
            msg.capabilities as Partial<ProviderCapabilities> | undefined
          );
        } else if (type === "state_change") {
          const prevStatus = statusRef.current;
          const nextStatus = msg.status as TaskStatus;
          statusRef.current = nextStatus;
          setStatus(nextStatus);
          if (nextStatus === "LISTENING_TO_LOCAL" && prevStatus === "AGENT_SPEAKING") {
            // Clear residual speaker tail so TTS echo doesn't trigger a false local turn
            preRollRef.current = [];
            rmsSpeakingRef.current = false;
            rmsSpeechFramesRef.current = 0;
            rmsSilenceStartRef.current = null;
            vadSpeakingRef.current = false;
          }
          if (msg.detail) setStatusDetail(String(msg.detail));
          if (msg.source_lang) setSourceLangState(String(msg.source_lang));
          if (msg.target_lang) setTargetLangState(String(msg.target_lang));
          if (msg.banner) setBanner(msg.banner as NativeBanner);
          if (typeof msg.last_latency_ms === "number") setLatencyMs(msg.last_latency_ms);
          if (nextStatus !== "BRIEFING" && briefingAutoStopTimerRef.current) {
            window.clearTimeout(briefingAutoStopTimerRef.current);
            briefingAutoStopTimerRef.current = null;
          }
          applyCapabilities(msg.provider as string | undefined, {
            ...(msg.provider_caps as Partial<ProviderCapabilities> | undefined),
            ...(msg.stt_mode ? { stt_mode: msg.stt_mode as SttMode } : {}),
            ...(msg.tts_mode ? { tts_mode: msg.tts_mode as TtsMode } : {}),
          });
        } else if (type === "latency_update") {
          if (typeof msg.latency_ms === "number") setLatencyMs(msg.latency_ms);
        } else if (type === "brief_transcript") {
          setBriefTranscript(String(msg.text || ""));
        } else if (type === "brief_parsed") {
          const parsed: BriefData = {
            objective: String(msg.objective || ""),
            local_context_role: String(msg.local_context_role || "Local"),
            persona_hint: String(msg.persona_hint || "Anna"),
            checklist: (msg.checklist as ChecklistItem[]) || [],
            hard_guardrails: (msg.hard_guardrails as string[]) || [],
            keyterms: (msg.keyterms as string[]) || [],
            raw_instruction: String(msg.raw_instruction || ""),
          };
          setBrief(parsed);
          setChecklist(parsed.checklist);
          setTranscripts([]);
          setPendingApproval(null);
          setTakeaway(null);
        } else if (type === "probing_update") {
          setActiveChecklistId((msg.active_checklist_id as string) || null);
          setActiveProbingLabel((msg.active_probing_label as string) || null);
          if (Array.isArray(msg.checklist)) {
            setChecklist(msg.checklist as ChecklistItem[]);
          }
        } else if (type === "fact_verified") {
          const item = msg.item as ChecklistItem;
          if (item) {
            setChecklist((prev) => {
              const exists = prev.some((c) => c.id === item.id);
              if (exists) {
                return prev.map((c) => (c.id === item.id ? item : c));
              }
              return [...prev, item];
            });
          }
        } else if (type === "transcript_line") {
          const entry = msg.entry as TranscriptEntry;
          if (entry) {
            setTranscripts((prev) => [...prev, entry]);
          }
        } else if (type === "approval_required") {
          setPendingApproval((msg.approval as ApprovalContext) || null);
          if (Array.isArray(msg.checklist)) {
            setChecklist(msg.checklist as ChecklistItem[]);
          }
          playDecisionChime();
        } else if (type === "takeaway_ready") {
          setTakeaway((msg.takeaway as TakeawayData) || null);
          if (Array.isArray(msg.checklist)) {
            setChecklist(msg.checklist as ChecklistItem[]);
          }
          if (Array.isArray(msg.conversation_history)) {
            setTranscripts(msg.conversation_history as TranscriptEntry[]);
          }
        } else if (type === "tts_start") {
          ttsStartTsRef.current = performance.now();
          beginTtsStream(String(msg.turn_id || ""), String(msg.purpose || "proxy"));
        } else if (type === "tts_fallback") {
          const tid = String(msg.turn_id || "");
          mseActiveRef.current = false;
          rawAudioChunksRef.current = [];
          activeTurnIdRef.current = tid;
          browserSpeak(String(msg.text || ""), String(msg.language_code || "en-IN"), tid);
        } else if (type === "tts_end") {
          const turnId = String(msg.turn_id || "");
          if (activeTurnIdRef.current === turnId) {
            ttsEndedTurnIdRef.current = turnId;
            if (rawAudioChunksRef.current.length === 0) {
              emitPlaybackDone(turnId);
            } else if (mseActiveRef.current) {
              tryEndMseStream(turnId);
            } else {
              playBufferedAudioFallback(rawAudioChunksRef.current, turnId);
            }
          }
        } else if (type === "audio_flush") {
          flushPlayback();
        } else if (type === "error_toast") {
          showError(String(msg.message || "Something went wrong"));
          if (msg.message && typeof msg.message === "string" && msg.message.includes("Didn't hear") && digitalStatusRef.current !== "DIGITAL_IDLE") {
            digitalStatusRef.current = "DIGITAL_IDLE";
            setDigitalStatus("DIGITAL_IDLE");
          }
        } else if (msg.type === "digital_state") {
          const prevDigital = digitalStatusRef.current;
          const nextDigital = msg.digital_status as DigitalTaskStatus;
          setDigitalStatus(nextDigital);
          digitalStatusRef.current = nextDigital;
          if (nextDigital !== "DIGITAL_LISTENING" && digitalAutoStopTimerRef.current) {
            window.clearTimeout(digitalAutoStopTimerRef.current);
            digitalAutoStopTimerRef.current = null;
          }
          if (nextDigital === "DIGITAL_LISTENING" && prevDigital === "DIGITAL_SPEAKING") {
            // Drop any speaker TTS tail from pre-roll before opening mic stream
            preRollRef.current = [];
            digitalSpeechHeardRef.current = false;
            flushPreRollToWs();
          }
          // Hands-free flow: once Saathi finishes asking a slot question, auto-listen for the user's reply
          // (Skip auto-mic when user is choosing a file from File Manager for photo upload!)
          if (
            prevDigital === "DIGITAL_SPEAKING" &&
            nextDigital === "DIGITAL_QUESTIONING" &&
            !digitalAwaitingPhotoRef.current
          ) {
            preRollRef.current = [];
            window.setTimeout(() => {
              if (digitalStatusRef.current === "DIGITAL_QUESTIONING") {
                digitalVoicePurposeRef.current = "slot";
                digitalSpeechHeardRef.current = false;
                digitalStatusRef.current = "DIGITAL_LISTENING";
                setDigitalStatus("DIGITAL_LISTENING");
                if (sttModeRef.current === "browser") {
                  startWebSpeech(
                    detectedLang || digitalPreviewLang,
                    (text) => {
                      digitalVoicePurposeRef.current = null;
                      sendJson({ type: "digital_slot_reply", text });
                    },
                    () => {
                      if (digitalStatusRef.current === "DIGITAL_LISTENING") {
                        setDigitalStatus("DIGITAL_QUESTIONING");
                        digitalStatusRef.current = "DIGITAL_QUESTIONING";
                      }
                    }
                  );
                } else {
                  sendJson({ type: "digital_start_slot_voice" });
                }
              }
            }, 220);
          }
        } else if (msg.type === "digital_intake_response") {
          digitalAwaitingPhotoRef.current = false;
          setDigitalAwaitingPhoto(false);
          setDigitalOpenPhotoPickerTick(0);
          const nextSt = (msg.digital_status as DigitalTaskStatus) ?? "DIGITAL_QUESTIONING";
          digitalStatusRef.current = nextSt;
          setDigitalStatus(nextSt);
          setDetectedLang((msg.detected_lang as string) ?? "en-IN");
          setDigitalCategoryId((msg.category_id as string) ?? "");
          setDigitalSlots((msg.slots as DigitalSlot[]) ?? []);
          setDigitalHistory((msg.history as DigitalTranscriptEntry[]) ?? []);
          setDigitalAskingSlot((msg.asking_slot as string) ?? "");
          if (msg.spoken_question) setDigitalCurrentQuestion(msg.spoken_question as string);
        } else if (msg.type === "digital_slot_update") {
          setDigitalSlots((msg.slots as DigitalSlot[]) ?? []);
          setDigitalHistory((msg.history as DigitalTranscriptEntry[]) ?? []);
          setDigitalAskingSlot((msg.asking_slot as string) ?? "");
          if (msg.spoken_reply) setDigitalCurrentQuestion(msg.spoken_reply as string);
          const shouldOpenPicker = Boolean(msg.open_photo_picker) || msg.next_action === "AWAIT_PHOTO";
          if (shouldOpenPicker) {
            digitalAwaitingPhotoRef.current = true;
            setDigitalAwaitingPhoto(true);
            setDigitalOpenPhotoPickerTick((t) => t + 1);
          } else if (msg.next_action === "READY_TO_SUBMIT") {
            digitalAwaitingPhotoRef.current = false;
            setDigitalAwaitingPhoto(false);
            digitalStatusRef.current = "DIGITAL_PORTAL_FILLING";
            setDigitalStatus("DIGITAL_PORTAL_FILLING");
          } else {
            digitalAwaitingPhotoRef.current = false;
            setDigitalAwaitingPhoto(false);
          }
        } else if (msg.type === "digital_photo_accepted") {
          digitalAwaitingPhotoRef.current = false;
          setDigitalAwaitingPhoto(false);
          setDigitalSlots((msg.slots as DigitalSlot[]) ?? []);
        } else if (msg.type === "digital_portal_field") {
          setDigitalPortalFields(prev => {
            const next = [...prev];
            next[msg.index as number] = { field: msg.field as string, value: msg.value as string, index: msg.index as number, total: msg.total as number };
            return next;
          });
        } else if (msg.type === "digital_receipt_ready") {
          digitalAwaitingPhotoRef.current = false;
          setDigitalAwaitingPhoto(false);
          setDigitalOpenPhotoPickerTick(0);
          const rec = msg.receipt as DigitalReceipt;
          setDigitalReceipt(rec);
          digitalStatusRef.current = "DIGITAL_RECEIPT_READY";
          setDigitalStatus("DIGITAL_RECEIPT_READY");
          try {
            const raw = localStorage.getItem("saathi_my_reports");
            const existing = raw ? (JSON.parse(raw) as DigitalReceipt[]) : [];
            const next = [rec, ...existing.filter((r) => r.tracking_id !== rec.tracking_id)].slice(0, 50);
            localStorage.setItem("saathi_my_reports", JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
        }
      };
    };

    // Slight defer avoids spurious StrictMode socket warnings before immediate cleanup
    const connectDelay = window.setTimeout(connectWs, 40);

    return () => {
      cancelled = true;
      window.clearTimeout(connectDelay);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      stopWebSpeech();
      flushPlayback();
      const ws = wsRef.current;
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [
    applyCapabilities,
    beginTtsStream,
    browserSpeak,
    emitPlaybackDone,
    flushPlayback,
    playBufferedAudioFallback,
    playDecisionChime,
    pumpMseQueue,
    sessionId,
    showError,
    stopWebSpeech,
    tryEndMseStream,
  ]);

  const flushPreRollToWs = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      preRollRef.current = [];
      return;
    }
    const frames = preRollRef.current;
    preRollRef.current = [];
    for (const f of frames) {
      ws.send(f);
    }
  }, []);

  const finalizeUserVoiceCapture = useCallback(() => {
    if (userVoiceAutoStopTimerRef.current) {
      window.clearTimeout(userVoiceAutoStopTimerRef.current);
      userVoiceAutoStopTimerRef.current = null;
    }
    const purpose = voiceCapturePurposeRef.current;
    voiceCapturePurposeRef.current = null;
    userVoiceSpeechHeardRef.current = false;
    capturingUserVoiceRef.current = false;
    setIsCapturingUserVoice(false);
    stopWebSpeech();
    if (purpose === "decision") {
      setPendingApproval(null);
      sendJson({ type: "user_decision", decision: "voice" });
    } else if (purpose === "stepin") {
      sendJson({ type: "step_in" });
    }
  }, [sendJson, stopWebSpeech]);

  const attachCloudWorkletAndVad = useCallback(
    async (stream: MediaStream, ctx: AudioContext, srcNode: AudioNode) => {
      if (!workletNodeRef.current) {
        await ctx.audioWorklet.addModule("/pcm-worklet.js");
        const worklet = new AudioWorkletNode(ctx, "pcm-processor");
        workletNodeRef.current = worklet;
        worklet.port.onmessage = (ev: MessageEvent<ArrayBuffer>) => {
          const chunk = ev.data;
          // Strictly mute STT mic capture while Saathi speaks (+250ms acoustic guard)
          if (ttsMicMutedRef.current) {
            return;
          }
          preRollRef.current.push(chunk);
          if (preRollRef.current.length > 12) {
            preRollRef.current.shift();
          }

          const ws = wsRef.current;
          if (!ws || ws.readyState !== WebSocket.OPEN) return;

          const st = statusRef.current;
          const dst = digitalStatusRef.current;
          if (capturingUserVoiceRef.current || st === "BRIEFING" || dst === "DIGITAL_LISTENING") {
            ws.send(chunk);
          } else if (st === "LISTENING_TO_LOCAL") {
            // Stream whenever Silero OR RMS safety detector hears speech (prevents missed quiet voices)
            if (useRmsFallbackRef.current || vadSpeakingRef.current || rmsSpeakingRef.current) {
              ws.send(chunk);
            }
          }
        };

        srcNode.connect(worklet);
        const muteGain = ctx.createGain();
        muteGain.gain.value = 0;
        worklet.connect(muteGain);
        muteGain.connect(ctx.destination);
      }

      if (!vadRef.current) {
        try {
          const { MicVAD } = await import("@ricky0123/vad-web");
          // Fast & noise-hardened Silero VAD: minSpeechFrames=4 catches crisp 1-word answers
          const vad = await MicVAD.new({
            stream,
            baseAssetPath: "/",
            onnxWASMBasePath: "/",
            model: "v5",
            frameSamples: 512,
            redemptionFrames: 18,
            preSpeechPadFrames: 8,
            minSpeechFrames: 3,
            positiveSpeechThreshold: 0.42,
            negativeSpeechThreshold: 0.28,
            onSpeechStart: () => {
              if (ttsMicMutedRef.current) return;
              if (briefingAutoStopTimerRef.current) {
                window.clearTimeout(briefingAutoStopTimerRef.current);
                briefingAutoStopTimerRef.current = null;
              }
              if (localAutoStopTimerRef.current) {
                window.clearTimeout(localAutoStopTimerRef.current);
                localAutoStopTimerRef.current = null;
              }
              if (digitalAutoStopTimerRef.current) {
                window.clearTimeout(digitalAutoStopTimerRef.current);
                digitalAutoStopTimerRef.current = null;
              }
              if (userVoiceAutoStopTimerRef.current) {
                window.clearTimeout(userVoiceAutoStopTimerRef.current);
                userVoiceAutoStopTimerRef.current = null;
              }
              if (capturingUserVoiceRef.current) {
                userVoiceSpeechHeardRef.current = true;
                return;
              }
              if (statusRef.current === "BRIEFING") {
                briefingSpeechHeardRef.current = true;
              }
              if (digitalStatusRef.current === "DIGITAL_LISTENING") {
                digitalSpeechHeardRef.current = true;
              }
              if (
                statusRef.current === "AGENT_SPEAKING" &&
                ttsPurposeRef.current === "proxy" &&
                performance.now() - ttsStartTsRef.current > 450
              ) {
                vadSpeakingRef.current = true;
                triggerBargeIn();
                flushPreRollToWs();
                return;
              }
              if (statusRef.current === "LISTENING_TO_LOCAL") {
                vadSpeakingRef.current = true;
                localSpeechHeardRef.current = true;
                flushPreRollToWs();
              }
            },
            onSpeechEnd: () => {
              vadSpeakingRef.current = false;
              if (ttsMicMutedRef.current) return;
              if (capturingUserVoiceRef.current && userVoiceSpeechHeardRef.current) {
                if (userVoiceAutoStopTimerRef.current) {
                  window.clearTimeout(userVoiceAutoStopTimerRef.current);
                }
                userVoiceAutoStopTimerRef.current = window.setTimeout(() => {
                  userVoiceAutoStopTimerRef.current = null;
                  if (capturingUserVoiceRef.current) {
                    finalizeUserVoiceCapture();
                  }
                }, 650);
                return;
              }
              if (statusRef.current === "LISTENING_TO_LOCAL" && localSpeechHeardRef.current) {
                if (localAutoStopTimerRef.current) {
                  window.clearTimeout(localAutoStopTimerRef.current);
                }
                localAutoStopTimerRef.current = window.setTimeout(() => {
                  localAutoStopTimerRef.current = null;
                  if (statusRef.current === "LISTENING_TO_LOCAL") {
                    localSpeechHeardRef.current = false;
                    sendJson({ type: "end_local_turn" });
                  }
                }, 380);
              } else if (statusRef.current === "BRIEFING" && briefingSpeechHeardRef.current) {
                if (briefingAutoStopTimerRef.current) {
                  window.clearTimeout(briefingAutoStopTimerRef.current);
                }
                briefingAutoStopTimerRef.current = window.setTimeout(() => {
                  briefingAutoStopTimerRef.current = null;
                  if (statusRef.current === "BRIEFING") {
                    stopWebSpeech();
                    sendJson({ type: "end_briefing" });
                  }
                }, 1350);
              } else if (digitalStatusRef.current === "DIGITAL_LISTENING" && digitalSpeechHeardRef.current) {
                if (digitalAutoStopTimerRef.current) {
                  window.clearTimeout(digitalAutoStopTimerRef.current);
                }
                const pauseMs = digitalVoicePurposeRef.current === "slot" ? 950 : 1200;
                digitalAutoStopTimerRef.current = window.setTimeout(() => {
                  digitalAutoStopTimerRef.current = null;
                  if (digitalStatusRef.current === "DIGITAL_LISTENING") {
                    stopWebSpeech();
                    const purpose = digitalVoicePurposeRef.current;
                    digitalVoicePurposeRef.current = null;
                    digitalStatusRef.current = "DIGITAL_THINKING";
                    setDigitalStatus("DIGITAL_THINKING");
                    if (purpose === "slot") {
                      sendJson({ type: "digital_slot_reply", text: "" });
                    } else {
                      sendJson({ type: "digital_end_intake", text: "" });
                    }
                  }
                }, pauseMs);
              }
            },
          });
          vad.start();
          vadRef.current = vad;
          useRmsFallbackRef.current = false;
          setVadMode("silero");
        } catch (vadErr) {
          console.warn("Silero VAD unavailable, engaging Web Audio RMS fallback:", vadErr);
          useRmsFallbackRef.current = true;
          setVadMode("rms");
        }
      }
    },
    [finalizeUserVoiceCapture, flushPreRollToWs, sendJson, stopWebSpeech, triggerBargeIn]
  );

  // Initialize Mic Capture + Speech-Band Noise Filter + optional Worklet/Silero VAD
  const ensureMicPipeline = useCallback(async () => {
    ensurePlaybackCtx();

    if (micStreamRef.current && captureCtxRef.current && processedNodeRef.current) {
      if (captureCtxRef.current.state === "suspended") {
        await captureCtxRef.current.resume();
      }
      if (sttModeRef.current === "cloud") {
        await attachCloudWorkletAndVad(
          filteredStreamRef.current || micStreamRef.current,
          captureCtxRef.current,
          processedNodeRef.current
        );
      }
      return true;
    }

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setMicWarning("mic_unsupported");
        return false;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
          sampleRate: 16000,
        },
      });
      micStreamRef.current = stream;

      const ctx = new AudioContext({ sampleRate: 16000 });
      captureCtxRef.current = ctx;
      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      const src = ctx.createMediaStreamSource(stream);
      micSourceRef.current = src;

      // Speech isolation chain: 110Hz high-pass -> 2.2kHz presence -> anti-alias lowpass -> gentle compressor
      const highpass = ctx.createBiquadFilter();
      highpass.type = "highpass";
      highpass.frequency.value = 110;
      highpass.Q.value = 0.707;

      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 2200;
      presence.Q.value = 0.85;
      presence.gain.value = 3.0;

      const lowpass = ctx.createBiquadFilter();
      lowpass.type = "lowpass";
      lowpass.frequency.value = 7200;
      lowpass.Q.value = 0.707;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 10;
      compressor.ratio.value = 2.5;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.14;

      src.connect(highpass);
      highpass.connect(presence);
      presence.connect(lowpass);
      lowpass.connect(compressor);
      processedNodeRef.current = compressor;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.65;
      micAnalyserRef.current = analyser;
      compressor.connect(analyser);

      // Clean denoised MediaStream for Silero VAD
      const vadDest = ctx.createMediaStreamDestination();
      compressor.connect(vadDest);
      filteredStreamRef.current = vadDest.stream;

      if (sttModeRef.current === "cloud") {
        await attachCloudWorkletAndVad(vadDest.stream, ctx, compressor);
      } else {
        useRmsFallbackRef.current = false;
        setVadMode("rms");
      }

      setMicWarning(null);
      setMicReady(true);
      return true;
    } catch {
      setMicWarning("mic_denied");
      return false;
    }
  }, [attachCloudWorkletAndVad, ensurePlaybackCtx, showError]);

  // Real-time audio visualization + RMS silence detector loop
  useEffect(() => {
    let rafId = 0;
    const freqBuf = new Uint8Array(32);
    const timeBuf = new Uint8Array(64);

    const tick = () => {
      const st = statusRef.current;
      const dst = digitalStatusRef.current;
      const analyser =
        (st === "AGENT_SPEAKING" || dst === "DIGITAL_SPEAKING") && speakerAnalyserRef.current
          ? speakerAnalyserRef.current
          : micAnalyserRef.current;

      if (
        analyser &&
        (st === "BRIEFING" ||
          st === "LISTENING_TO_LOCAL" ||
          st === "AGENT_SPEAKING" ||
          dst === "DIGITAL_LISTENING" ||
          dst === "DIGITAL_SPEAKING")
      ) {
        analyser.getByteFrequencyData(freqBuf);
        const bars: number[] = [];
        let sum = 0;
        for (let i = 0; i < 16; i++) {
          const val = (freqBuf[i] || 0) / 255;
          bars.push(Math.max(0.08, Math.min(1, val * 1.25)));
          sum += val;
        }
        setFrequencyBars(bars);
        setAudioLevel(Math.min(1, (sum / 16) * 1.4));
      } else {
        setAudioLevel(0);
        setFrequencyBars((prev) => prev.map((v) => Math.max(0.08, v * 0.85)));
      }

      // Dual RMS speech energy detector (primary when Silero unavailable, safety net alongside Silero)
      if (sttModeRef.current === "cloud" && micAnalyserRef.current && !ttsMicMutedRef.current) {
        micAnalyserRef.current.getByteTimeDomainData(timeBuf);
        let sq = 0;
        for (let i = 0; i < timeBuf.length; i++) {
          const norm = (timeBuf[i] - 128) / 128;
          sq += norm * norm;
        }
        const rms = Math.sqrt(sq / timeBuf.length);

        if (st === "LISTENING_TO_LOCAL" || dst === "DIGITAL_LISTENING") {
          if (rms > 0.022) {
            rmsSpeechFramesRef.current += 1;
            if (rmsSpeechFramesRef.current >= 3) {
              if (!rmsSpeakingRef.current && st === "LISTENING_TO_LOCAL" && !vadSpeakingRef.current) {
                flushPreRollToWs();
              }
              rmsSpeakingRef.current = true;
              rmsSilenceStartRef.current = null;
              if (dst === "DIGITAL_LISTENING") digitalSpeechHeardRef.current = true;
            }
          } else if (rmsSpeakingRef.current) {
            if (rmsSilenceStartRef.current === null) {
              rmsSilenceStartRef.current = performance.now();
            } else if (
              !vadSpeakingRef.current &&
              performance.now() - rmsSilenceStartRef.current >=
                (dst === "DIGITAL_LISTENING"
                  ? (digitalVoicePurposeRef.current === "slot" ? 950 : 1200)
                  : 700)
            ) {
              rmsSpeakingRef.current = false;
              rmsSpeechFramesRef.current = 0;
              rmsSilenceStartRef.current = null;
              if (dst === "DIGITAL_LISTENING") {
                stopDigitalListening();
              } else {
                sendJson({ type: "end_local_turn" });
              }
            }
          }
        } else {
          rmsSpeakingRef.current = false;
          rmsSpeechFramesRef.current = 0;
          rmsSilenceStartRef.current = null;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [flushPreRollToWs, sendJson, triggerBargeIn]);

  useEffect(() => {
    return () => {
      vadRef.current?.destroy();
      captureCtxRef.current?.close().catch(() => {});
      playbackCtxRef.current?.close().catch(() => {});
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // Public actions
  const switchProvider = useCallback(
    (mode: "free" | "sarvam") => {
      providerExplicitlySwitchedRef.current = true;
      sendJson({ type: "switch_provider", provider: mode });
    },
    [sendJson]
  );

  const setLanguages = useCallback(
    (src: string, tgt: string) => {
      setSourceLangState(src);
      setTargetLangState(tgt);
      if (DEFAULT_BANNERS[tgt]) setBanner(DEFAULT_BANNERS[tgt]);
      sendJson({ type: "set_languages", source_lang: src, target_lang: tgt });
    },
    [sendJson]
  );

  const stopBriefing = useCallback(
    (textOverride?: string) => {
      if (briefingAutoStopTimerRef.current) {
        window.clearTimeout(briefingAutoStopTimerRef.current);
        briefingAutoStopTimerRef.current = null;
      }
      stopWebSpeech();
      sendJson({
        type: "end_briefing",
        ...(textOverride ? { text: textOverride } : {}),
      });
    },
    [sendJson, stopWebSpeech]
  );

  const startBriefing = useCallback(async () => {
    flushPlayback();
    setBriefTranscript("");
    briefingSpeechHeardRef.current = false;
    if (briefingAutoStopTimerRef.current) {
      window.clearTimeout(briefingAutoStopTimerRef.current);
      briefingAutoStopTimerRef.current = null;
    }

    if (sttModeRef.current === "browser") {
      await ensureMicPipeline();
      setStatus("BRIEFING");
      statusRef.current = "BRIEFING";
      setStatusDetail("Listening via browser mic…");
      startWebSpeech(
        sourceLangRef.current,
        (text) => {
          setBriefTranscript(text);
          stopBriefing(text);
        },
        () => {
          if (statusRef.current === "BRIEFING") {
            setStatus("IDLE");
            statusRef.current = "IDLE";
            setStatusDetail("Ready");
          }
        }
      );
      return;
    }

    const ok = await ensureMicPipeline();
    if (!ok) return;
    sendJson({ type: "start_briefing" });
  }, [ensureMicPipeline, flushPlayback, sendJson, startWebSpeech, stopBriefing]);

  const submitTextBrief = useCallback(
    async (text: string) => {
      stopWebSpeech();
      ensurePlaybackCtx();
      setBriefTranscript(text);
      sendJson({ type: "end_briefing", text });
    },
    [ensurePlaybackCtx, sendJson, stopWebSpeech]
  );

  const startProxy = useCallback(async () => {
    await ensureMicPipeline();
    flushPlayback();
    sendJson({ type: "start_proxy" });
  }, [ensureMicPipeline, flushPlayback, sendJson]);

  const captureLocalTurn = useCallback(() => {
    if (sttModeRef.current !== "browser") return;
    startWebSpeech(targetLangRef.current, (text) => {
      sendJson({ type: "end_local_turn", text });
    });
  }, [sendJson, startWebSpeech]);

  const submitLocalText = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      flushPlayback();
      stopWebSpeech();
      sendJson({ type: "end_local_turn", text: cleaned });
    },
    [flushPlayback, sendJson, stopWebSpeech]
  );

  const finishLocalTurnManually = useCallback(() => {
    if (localAutoStopTimerRef.current) {
      window.clearTimeout(localAutoStopTimerRef.current);
      localAutoStopTimerRef.current = null;
    }
    localSpeechHeardRef.current = false;
    flushPreRollToWs();
    vadSpeakingRef.current = false;
    sendJson({ type: "end_local_turn" });
  }, [flushPreRollToWs, sendJson]);

  const submitUserDecision = useCallback(
    (decision: "approve" | "counter" | "decline" | "voice", note?: string) => {
      if (userVoiceAutoStopTimerRef.current) {
        window.clearTimeout(userVoiceAutoStopTimerRef.current);
        userVoiceAutoStopTimerRef.current = null;
      }
      voiceCapturePurposeRef.current = null;
      userVoiceSpeechHeardRef.current = false;
      capturingUserVoiceRef.current = false;
      setIsCapturingUserVoice(false);
      stopWebSpeech();
      flushPlayback();
      setPendingApproval(null);
      sendJson({ type: "user_decision", decision, note });
    },
    [flushPlayback, sendJson, stopWebSpeech]
  );

  const startUserVoiceDecision = useCallback(async () => {
    flushPlayback();
    const ok = await ensureMicPipeline();
    if (!ok) return;
    if (sttModeRef.current === "browser") {
      setIsCapturingUserVoice(true);
      startWebSpeech(
        sourceLangRef.current,
        (text) => {
          setIsCapturingUserVoice(false);
          submitUserDecision("voice", text);
        },
        () => setIsCapturingUserVoice(false)
      );
      return;
    }
    preRollRef.current = [];
    userVoiceSpeechHeardRef.current = false;
    voiceCapturePurposeRef.current = "decision";
    sendJson({ type: "start_user_voice" });
    capturingUserVoiceRef.current = true;
    setIsCapturingUserVoice(true);
  }, [ensureMicPipeline, flushPlayback, sendJson, startWebSpeech, submitUserDecision]);

  const stopUserVoiceDecision = useCallback(() => {
    voiceCapturePurposeRef.current = "decision";
    finalizeUserVoiceCapture();
  }, [finalizeUserVoiceCapture]);

  const startStepInVoice = useCallback(async () => {
    flushPlayback();
    const ok = await ensureMicPipeline();
    if (!ok) return;
    if (sttModeRef.current === "browser") {
      setIsCapturingUserVoice(true);
      startWebSpeech(
        sourceLangRef.current,
        (text) => {
          setIsCapturingUserVoice(false);
          sendJson({ type: "step_in", text });
        },
        () => setIsCapturingUserVoice(false)
      );
      return;
    }
    preRollRef.current = [];
    userVoiceSpeechHeardRef.current = false;
    voiceCapturePurposeRef.current = "stepin";
    sendJson({ type: "start_user_voice" });
    capturingUserVoiceRef.current = true;
    setIsCapturingUserVoice(true);
  }, [ensureMicPipeline, flushPlayback, sendJson, startWebSpeech]);

  const stopStepInVoice = useCallback(() => {
    voiceCapturePurposeRef.current = "stepin";
    finalizeUserVoiceCapture();
  }, [finalizeUserVoiceCapture]);

  const clearUserVoiceCapture = useCallback(() => {
    if (userVoiceAutoStopTimerRef.current) {
      window.clearTimeout(userVoiceAutoStopTimerRef.current);
      userVoiceAutoStopTimerRef.current = null;
    }
    voiceCapturePurposeRef.current = null;
    userVoiceSpeechHeardRef.current = false;
    capturingUserVoiceRef.current = false;
    setIsCapturingUserVoice(false);
  }, []);

  const submitStepInText = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      clearUserVoiceCapture();
      stopWebSpeech();
      flushPlayback();
      sendJson({ type: "step_in", text: cleaned });
    },
    [clearUserVoiceCapture, flushPlayback, sendJson, stopWebSpeech]
  );

  const wrapUpNow = useCallback(() => {
    clearUserVoiceCapture();
    stopWebSpeech();
    flushPlayback();
    sendJson({ type: "force_complete" });
  }, [clearUserVoiceCapture, flushPlayback, sendJson, stopWebSpeech]);

  const replayTakeaway = useCallback(() => {
    ensurePlaybackCtx();
    sendJson({ type: "replay_takeaway" });
  }, [ensurePlaybackCtx, sendJson]);

  const askFollowup = useCallback(
    async (text: string) => {
      setTakeaway(null);
      await ensureMicPipeline();
      sendJson({ type: "ask_followup", text });
    },
    [ensureMicPipeline, sendJson]
  );

  const abortAllTurns = useCallback(() => {
    clearUserVoiceCapture();
    stopWebSpeech();
    flushPlayback();
    digitalAwaitingPhotoRef.current = false;
    setDigitalAwaitingPhoto(false);
    setDigitalOpenPhotoPickerTick(0);
    if (localAutoStopTimerRef.current) {
      window.clearTimeout(localAutoStopTimerRef.current);
      localAutoStopTimerRef.current = null;
    }
    if (briefingAutoStopTimerRef.current) {
      window.clearTimeout(briefingAutoStopTimerRef.current);
      briefingAutoStopTimerRef.current = null;
    }
    if (digitalAutoStopTimerRef.current) {
      window.clearTimeout(digitalAutoStopTimerRef.current);
      digitalAutoStopTimerRef.current = null;
    }
  }, [clearUserVoiceCapture, flushPlayback, stopWebSpeech]);

  const resetSession = useCallback(() => {
    abortAllTurns();
    statusRef.current = "IDLE";
    setStatus("IDLE");
    setStatusDetail("Ready");
    setErrorToast(null);
    setBrief(null);
    setBriefTranscript("");
    setChecklist([]);
    setActiveChecklistId(null);
    setActiveProbingLabel(null);
    setTranscripts([]);
    setPendingApproval(null);
    setTakeaway(null);
    sendJson({ type: "reset_session" });
  }, [abortAllTurns, sendJson]);

  // ── Digital Task actions ──────────────────────────────────────────────────

  const captureGps = useCallback(async () => {
    const token = turnTokenRef.current;
    const applyFallback = () => {
      if (turnTokenRef.current !== token) return;
      const fallback = {
        lat: 0,
        lng: 0,
        accuracy: 0,
        label: "Ward 12, Local Area — PIN 500001",
      };
      setDigitalGps((prev) => prev ?? fallback);
      sendJson({ type: "digital_set_gps", lat: 0, lng: 0, label: fallback.label });
    };

    if (typeof navigator === "undefined" || !navigator.geolocation) {
      applyFallback();
      return;
    }
    try {
      const pos = await new Promise<GeolocationPosition>((res, rej) => {
        navigator.geolocation.getCurrentPosition(res, rej, {
          timeout: 5000,
          maximumAge: 60000,
        });
      });
      if (turnTokenRef.current !== token) return;
      const { latitude: lat, longitude: lng, accuracy } = pos.coords;
      let label = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
      try {
        if (fetchAbortRef.current) fetchAbortRef.current.abort();
        fetchAbortRef.current = new AbortController();
        const r = await fetch(
          `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
          {
            headers: { "User-Agent": "SaathiApp/1.0" },
            signal: fetchAbortRef.current.signal,
          }
        );
        if (r.ok) {
          const data = (await r.json()) as {
            display_name?: string;
            address?: {
              suburb?: string;
              neighbourhood?: string;
              road?: string;
              city?: string;
              town?: string;
              postcode?: string;
            };
          };
          if (data.address) {
            const parts = [
              data.address.road,
              data.address.neighbourhood || data.address.suburb,
              data.address.city || data.address.town,
              data.address.postcode ? `PIN ${data.address.postcode}` : "",
            ].filter(Boolean);
            if (parts.length > 0) {
              label = parts.join(", ");
            } else if (data.display_name) {
              label = data.display_name;
            }
          } else if (data.display_name) {
            label = data.display_name;
          }
        }
      } catch {
        // Fallback to raw coordinate label
      }
      setDigitalGps({ lat, lng, accuracy, label });
      sendJson({ type: "digital_set_gps", lat, lng, label });
    } catch {
      applyFallback();
    }
  }, [sendJson]);

  const updateDigitalLandmark = useCallback(
    (landmark: string) => {
      const cleaned = landmark.trim();
      setDigitalGps((prev) =>
        prev
          ? { ...prev, label: cleaned }
          : { lat: 0, lng: 0, accuracy: 0, label: cleaned }
      );
      if (cleaned) {
        sendJson({ type: "digital_set_landmark", landmark: cleaned });
      }
    },
    [sendJson]
  );

  const startDigitalListening = useCallback(async (categoryId?: string) => {
    flushPlayback();
    digitalAwaitingPhotoRef.current = false;
    setDigitalAwaitingPhoto(false);
    setDigitalOpenPhotoPickerTick(0);
    setDigitalPortalFields([]);
    setDigitalReceipt(null);
    digitalVoicePurposeRef.current = "intake";
    digitalSpeechHeardRef.current = false;
    if (digitalAutoStopTimerRef.current) {
      window.clearTimeout(digitalAutoStopTimerRef.current);
      digitalAutoStopTimerRef.current = null;
    }

    const ok = await ensureMicPipeline();
    if (!ok) return;

    captureGps().catch(() => undefined);

    if (sttModeRef.current === "browser") {
      setDigitalStatus("DIGITAL_LISTENING");
      digitalStatusRef.current = "DIGITAL_LISTENING";
      // Try multiple languages for auto-detection in browser STT mode
      const tryLangs = ["te-IN", "hi-IN", "ta-IN", "kn-IN", "en-IN"];
      const tryLang = tryLangs.includes(digitalPreviewLang) ? digitalPreviewLang : "hi-IN";
      startWebSpeech(
        tryLang,
        (text) => {
          digitalVoicePurposeRef.current = null;
          sendJson({ type: "digital_end_intake", text });
        },
        () => {
          if (digitalStatusRef.current === "DIGITAL_LISTENING") {
            setDigitalStatus("DIGITAL_IDLE");
            digitalStatusRef.current = "DIGITAL_IDLE";
          }
        }
      );
      return;
    }

    const hasPreset = Boolean(categoryId);
    digitalStatusRef.current = hasPreset ? "DIGITAL_SPEAKING" : "DIGITAL_LISTENING";
    setDigitalStatus(hasPreset ? "DIGITAL_SPEAKING" : "DIGITAL_LISTENING");
    sendJson({ type: "digital_start_listening", category_id: categoryId, speak_prompt: hasPreset });
    if (!hasPreset) {
      flushPreRollToWs();
    }
  }, [captureGps, digitalPreviewLang, ensureMicPipeline, flushPlayback, flushPreRollToWs, sendJson, startWebSpeech]);

  const stopDigitalListening = useCallback((browserText?: string) => {
    if (digitalAutoStopTimerRef.current) {
      window.clearTimeout(digitalAutoStopTimerRef.current);
      digitalAutoStopTimerRef.current = null;
    }
    stopWebSpeech();
    const purpose = digitalVoicePurposeRef.current;
    digitalVoicePurposeRef.current = null;
    digitalStatusRef.current = "DIGITAL_THINKING";
    setDigitalStatus("DIGITAL_THINKING");
    if (purpose === "slot") {
      sendJson({ type: "digital_slot_reply", text: browserText ?? "" });
    } else {
      sendJson({ type: "digital_end_intake", text: browserText ?? "" });
    }
  }, [sendJson, stopWebSpeech]);

  const startDigitalSlotVoice = useCallback(async () => {
    flushPlayback();
    digitalVoicePurposeRef.current = "slot";
    digitalSpeechHeardRef.current = false;
    if (digitalAutoStopTimerRef.current) {
      window.clearTimeout(digitalAutoStopTimerRef.current);
      digitalAutoStopTimerRef.current = null;
    }
    const ok = await ensureMicPipeline();
    if (!ok) return;

    if (sttModeRef.current === "browser") {
      setDigitalStatus("DIGITAL_LISTENING");
      digitalStatusRef.current = "DIGITAL_LISTENING";
      startWebSpeech(
        detectedLang || digitalPreviewLang,
        (text) => {
          digitalVoicePurposeRef.current = null;
          sendJson({ type: "digital_slot_reply", text });
        },
        () => {
          if (digitalStatusRef.current === "DIGITAL_LISTENING") {
            setDigitalStatus("DIGITAL_QUESTIONING");
            digitalStatusRef.current = "DIGITAL_QUESTIONING";
          }
        }
      );
      return;
    }

    digitalStatusRef.current = "DIGITAL_LISTENING";
    setDigitalStatus("DIGITAL_LISTENING");
    sendJson({ type: "digital_start_slot_voice" });
    flushPreRollToWs();
  }, [detectedLang, digitalPreviewLang, ensureMicPipeline, flushPlayback, flushPreRollToWs, sendJson, startWebSpeech]);

  const sendDigitalSlotReply = useCallback((text: string) => {
    flushPlayback();
    stopWebSpeech();
    sendJson({ type: "digital_slot_reply", text });
  }, [flushPlayback, sendJson, stopWebSpeech]);

  const uploadDigitalPhoto = useCallback((file: File) => {
    digitalAwaitingPhotoRef.current = false;
    setDigitalAwaitingPhoto(false);
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        try {
          const maxWidth = 1024;
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.drawImage(img, 0, 0, w, h);
            const compressed = canvas.toDataURL("image/jpeg", 0.75);
            setDigitalPhotoDataUrl(compressed);
            sendJson({ type: "digital_photo_upload", filename: file.name, data_url: compressed });
            return;
          }
        } catch {
          // Fall back to raw data URL if canvas fails
        }
        setDigitalPhotoDataUrl(rawUrl);
        sendJson({ type: "digital_photo_upload", filename: file.name, data_url: rawUrl });
      };
      img.onerror = () => {
        setDigitalPhotoDataUrl(rawUrl);
        sendJson({ type: "digital_photo_upload", filename: file.name, data_url: rawUrl });
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }, [sendJson]);

  const submitDigitalNow = useCallback(() => {
    digitalAwaitingPhotoRef.current = false;
    setDigitalAwaitingPhoto(false);
    setDigitalOpenPhotoPickerTick(0);
    flushPlayback();
    sendJson({ type: "digital_submit" });
  }, [flushPlayback, sendJson]);

  const speakDigitalCategory = useCallback((categoryId: string, lang: string) => {
    ensurePlaybackCtx();
    sendJson({ type: "digital_speak_category", category_id: categoryId, lang });
  }, [ensurePlaybackCtx, sendJson]);

  const replayDigitalConfirmation = useCallback(() => {
    ensurePlaybackCtx();
    sendJson({ type: "digital_replay_confirmation" });
  }, [ensurePlaybackCtx, sendJson]);

  const resetDigital = useCallback(() => {
    abortAllTurns();
    digitalAwaitingPhotoRef.current = false;
    setDigitalAwaitingPhoto(false);
    setDigitalOpenPhotoPickerTick(0);
    digitalVoicePurposeRef.current = null;
    digitalStatusRef.current = "DIGITAL_IDLE";
    setDigitalStatus("DIGITAL_IDLE");
    setDigitalSlots([]);
    setDigitalHistory([]);
    setDigitalPortalFields([]);
    setDigitalReceipt(null);
    setDigitalCurrentQuestion("");
    setDigitalPhotoDataUrl(null);
    sendJson({ type: "digital_reset" });
  }, [abortAllTurns, sendJson]);

  const setDigitalPreviewLangRemote = useCallback((lang: string) => {
    setDigitalPreviewLang(lang);
    sendJson({ type: "digital_set_preview_lang", lang });
  }, [sendJson]);

  return {
    sessionId,
    connected,
    providerMode,
    providerLabel,
    providerDetail,
    sttMode,
    ttsMode,
    hasSarvamKey,
    hasFreeKeys,
    status,
    statusDetail,
    sourceLang,
    targetLang,
    banner,
    latencyMs,
    errorToast,
    briefTranscript,
    brief,
    checklist,
    activeChecklistId,
    activeProbingLabel,
    transcripts,
    pendingApproval,
    takeaway,
    micReady,
    vadMode,
    audioLevel,
    frequencyBars,
    isCapturingUserVoice,
    switchProvider,
    setLanguages,
    startBriefing,
    stopBriefing,
    submitTextBrief,
    startProxy,
    triggerBargeIn,
    captureLocalTurn,
    submitLocalText,
    finishLocalTurnManually,
    submitUserDecision,
    startUserVoiceDecision,
    stopUserVoiceDecision,
    startStepInVoice,
    stopStepInVoice,
    submitStepInText,
    wrapUpNow,
    replayTakeaway,
    askFollowup,
    resetSession,
    dismissError: () => setErrorToast(null),
    // Digital Task
    digitalStatus,
    detectedLang,
    digitalCategoryId,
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
    micWarning,
    dismissMicWarning: () => setMicWarning(null),
    abortAllTurns,
    captureGps,
    updateDigitalLandmark,
    startDigitalListening,
    stopDigitalListening,
    startDigitalSlotVoice,
    sendDigitalSlotReply,
    uploadDigitalPhoto,
    submitDigitalNow,
    speakDigitalCategory,
    replayDigitalConfirmation,
    resetDigital,
    setDigitalPreviewLang: setDigitalPreviewLangRemote,
  };
}