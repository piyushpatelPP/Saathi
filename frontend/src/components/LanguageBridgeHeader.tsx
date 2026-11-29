import React, { useEffect, useRef, useState } from "react";
import { ArrowLeftRight, ArrowRight, ChevronDown, FileText, Globe, Lock, Mic, RotateCcw } from "lucide-react";
import { SOURCE_LANGUAGES, TARGET_LANGUAGES } from "../hooks/useSaathiSession";
import type { SttMode } from "../types";
import { SUPPORTED_LANGS, useLang } from "../contexts/LangContext";
import type { AppLang } from "../i18n";

interface LanguageBridgeHeaderProps {
  sourceLang: string;
  targetLang: string;
  onChangeLanguages: (src: string, tgt: string) => void;
  onSelectAppLanguage?: (lang: AppLang) => void;
  connected: boolean;
  latencyMs: number | null;
  providerName: string;
  providerLabel: string;
  providerDetail?: string;
  sttMode: SttMode;
  hasSarvamKey: boolean;
  hasFreeKeys: boolean;
  onSwitchProvider: (mode: "free" | "sarvam") => void;
  locked?: boolean;
  hideBridge?: boolean;
  reportsCount?: number;
  onOpenReports?: () => void;
  onOpenLanguageModal?: () => void;
  onResetDemo?: () => void | Promise<void>;
}

function getSpeedMeta(latencyMs: number): { label: string; dot: string; tone: string } {
  if (latencyMs < 1300) {
    return {
      label: "Fast",
      dot: "bg-[#10B981]",
      tone: "bg-emerald-50/90 border-emerald-200/80 text-emerald-800",
    };
  }
  if (latencyMs <= 2800) {
    return {
      label: "Normal",
      dot: "bg-zinc-500",
      tone: "bg-white/90 border-[#E6E4DD] text-[#52525B]",
    };
  }
  return {
    label: "Slow",
    dot: "bg-[#D97706]",
    tone: "bg-amber-50/90 border-amber-200/80 text-amber-800",
  };
}

export const LanguageBridgeHeader: React.FC<LanguageBridgeHeaderProps> = ({
  sourceLang,
  targetLang,
  onChangeLanguages,
  onSelectAppLanguage,
  connected,
  latencyMs,
  providerName,
  sttMode,
  hasSarvamKey,
  hasFreeKeys,
  onSwitchProvider,
  locked = false,
  hideBridge = false,
  reportsCount = 0,
  onOpenReports,
  onOpenLanguageModal,
  onResetDemo,
}) => {
  const { appLang, setAppLang, t } = useLang();
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const currentLangMeta = SUPPORTED_LANGS.find((l) => l.code === appLang) ?? SUPPORTED_LANGS[0];
  const canToggleEngine = (hasSarvamKey && hasFreeKeys) || hasSarvamKey || providerName === "sarvam";
  const speed = latencyMs !== null ? getSpeedMeta(latencyMs) : null;
  const canSwap =
    !locked &&
    SOURCE_LANGUAGES.some((l) => l.code === targetLang) &&
    TARGET_LANGUAGES.some((l) => l.code === sourceLang);

  const handleChooseAppLang = (code: AppLang) => {
    setAppLang(code);
    onSelectAppLanguage?.(code);
    setLangMenuOpen(false);
  };

  const brandBlock = (
    <div className="flex items-center gap-2 min-w-0">
      {/* Saathi logo: bold "saathi" text + gradient speech-bubble icon */}
      <div className="flex items-center gap-0 shrink-0">
        <span className="font-extrabold tracking-tight text-[22px] sm:text-[26px] text-[#18181B] leading-none select-none">
          saathi
        </span>
        <div className="ml-1 w-9 h-8 relative shrink-0">
          <svg viewBox="0 0 44 40" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full drop-shadow-sm">
            <defs>
              <linearGradient id="bubble-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#F472B6" />
                <stop offset="60%" stopColor="#F97316" />
                <stop offset="100%" stopColor="#E05A2B" />
              </linearGradient>
            </defs>
            <rect x="2" y="1" width="40" height="30" rx="9" fill="url(#bubble-grad)" />
            <polygon points="6,31 18,31 10,40" fill="url(#bubble-grad)" />
            <rect x="9" y="11" width="3.5" height="10" rx="1.75" fill="white" opacity="0.92" />
            <rect x="15" y="7" width="3.5" height="18" rx="1.75" fill="white" opacity="0.92" />
            <rect x="21" y="9" width="3.5" height="14" rx="1.75" fill="white" opacity="0.92" />
            <rect x="27" y="12" width="3.5" height="8" rx="1.75" fill="white" opacity="0.92" />
            <rect x="33" y="14" width="3.5" height="5" rx="1.75" fill="white" opacity="0.75" />
          </svg>
        </div>
      </div>

      {sttMode === "browser" && (
        <span className="font-mono-tech text-[10px] px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 shrink-0">
          Browser Mic
        </span>
      )}
    </div>
  );

  const langSwitcherPill = (
    <div className="relative" ref={langMenuRef}>
      <button
        type="button"
        onClick={() => setLangMenuOpen((o) => !o)}
        aria-label={t("app_lang_label")}
        className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border bg-white border-[#E6E4DD] text-[#18181B] hover:bg-[#ECEAE3] transition cursor-pointer"
      >
        <Globe className="w-3 h-3 text-[#E05A2B]" />
        <span>{currentLangMeta.native}</span>
        <ChevronDown className="w-3 h-3 text-[#71717A]" />
      </button>

      {langMenuOpen && (
        <div className="absolute right-0 mt-1.5 w-40 bg-white border border-[#E6E4DD] rounded-2xl shadow-xl p-1 z-50">
          {SUPPORTED_LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => handleChooseAppLang(l.code)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                appLang === l.code
                  ? "bg-orange-50 text-[#E05A2B]"
                  : "text-[#18181B] hover:bg-[#F7F6F2]"
              }`}
            >
              <span>{l.native}</span>
              <span className="text-[10px] text-[#71717A] font-normal">{l.label}</span>
            </button>
          ))}
          {onOpenLanguageModal && (
            <button
              type="button"
              onClick={() => {
                setLangMenuOpen(false);
                onOpenLanguageModal();
              }}
              className="w-full flex items-center gap-1.5 px-3 py-2 mt-1 border-t border-[#ECEAE3] text-[11px] font-semibold text-[#E05A2B] hover:bg-orange-50/70 rounded-b-xl transition cursor-pointer"
            >
              <Mic className="w-3 h-3 shrink-0" />
              <span className="truncate">{t("reopen_welcome")}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );

  const statusBlock = (
    <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
      {langSwitcherPill}

      {onOpenReports && (
        <button
          type="button"
          onClick={onOpenReports}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border bg-white border-[#E6E4DD] text-[#18181B] hover:bg-[#ECEAE3] transition cursor-pointer"
        >
          <FileText className="w-3 h-3 text-[#E05A2B]" />
          <span className="hidden sm:inline">{t("my_reports")}</span>
          {reportsCount > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-[#E05A2B] text-white text-[10px] font-bold leading-tight">
              {reportsCount}
            </span>
          )}
        </button>
      )}

      {speed && latencyMs !== null && (
        <span
          title={`Round-trip latency: ~${latencyMs}ms`}
          className={`hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono-tech font-semibold px-2.5 py-1 rounded-full border ${speed.tone}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${speed.dot}`} />
          {latencyMs}ms
        </span>
      )}

      {canToggleEngine && (
        <button
          type="button"
          disabled={locked}
          onClick={() => onSwitchProvider(providerName === "sarvam" ? "free" : "sarvam")}
          title={
            locked
              ? "Finish or reset conversation to switch engine"
              : providerName === "sarvam"
                ? "Switch to Free Tier engine"
                : "Switch to Sarvam Pro engine"
          }
          className="hidden sm:inline-flex text-[11px] font-semibold px-2.5 py-1 rounded-full border cursor-pointer transition bg-white border-[#E6E4DD] text-[#18181B] hover:bg-[#ECEAE3] disabled:opacity-55 disabled:cursor-not-allowed"
        >
          {providerName === "sarvam" ? "Sarvam Pro" : "Free Tier"}
        </button>
      )}

      {onResetDemo && (
        <button
          type="button"
          onClick={onResetDemo}
          title={t("reset_demo")}
          aria-label={t("reset_demo")}
          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border bg-white border-[#E6E4DD] text-[#18181B] hover:border-[#E05A2B]/50 hover:bg-orange-50/60 hover:text-[#E05A2B] transition cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden lg:inline">{t("reset_demo")}</span>
        </button>
      )}

      <span
        className={`inline-flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold tracking-wider px-2.5 py-1 rounded-full border transition-colors ${
          connected
            ? "bg-emerald-50/90 border-emerald-200/80 text-emerald-800"
            : "bg-amber-50 border-amber-300 text-amber-800 animate-pulse"
        }`}
      >
        <span
          className={`w-1.5 h-1.5 rounded-full ${
            connected ? "bg-[#10B981]" : "bg-[#D97706]"
          }`}
        />
        {connected ? t("live_badge") : t("reconnecting_badge")}
      </span>
    </div>
  );

  const bridgePill = (
    <div className="w-full md:max-w-md min-w-0 flex items-center justify-between gap-1.5 bg-white/95 border border-[#E6E4DD] rounded-2xl p-1 shadow-[0_1px_3px_rgba(24,24,27,0.04)]">
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 bg-[#F7F6F2] rounded-xl px-2 sm:px-2.5 py-1.5">
        <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#71717A] shrink-0">
          {t("you_label")}
        </span>
        <select
          aria-label="Your language"
          disabled={locked}
          value={sourceLang}
          onChange={(e) => onChangeLanguages(e.target.value, targetLang)}
          className="min-w-0 flex-1 text-xs sm:text-[13px] font-semibold text-[#18181B] bg-transparent focus:outline-none cursor-pointer disabled:opacity-70 disabled:cursor-not-allowed truncate"
        >
          {SOURCE_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label} ({l.native})
            </option>
          ))}
        </select>
      </div>

      {canSwap ? (
        <button
          type="button"
          onClick={() => onChangeLanguages(targetLang, sourceLang)}
          title="Swap languages"
          aria-label="Swap source and target languages"
          className="flex items-center justify-center w-7 h-7 rounded-xl bg-gradient-to-r from-[#F7F6F2] to-orange-50 hover:from-[#ECEAE3] hover:to-orange-100 border border-[#E6E4DD] text-[#52525B] hover:text-[#E05A2B] transition shrink-0 cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
        </button>
      ) : (
        <div
          title={locked ? "Language bridge locked during live conversation" : "Translates to"}
          className="flex items-center justify-center w-7 h-7 rounded-xl bg-[#F7F6F2] border border-[#E6E4DD]/80 text-[#71717A] shrink-0"
        >
          {locked ? <Lock className="w-3 h-3" /> : <ArrowRight className="w-3.5 h-3.5" />}
        </div>
      )}

      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 bg-gradient-to-r from-orange-50/75 to-orange-50/40 border border-orange-200/60 rounded-xl px-2 sm:px-2.5 py-1.5">
        <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-[#C2410C] shrink-0">
          {t("local_label")}
        </span>
        <select
          aria-label="Local person's language"
          disabled={locked}
          value={targetLang}
          onChange={(e) => onChangeLanguages(sourceLang, e.target.value)}
          className="min-w-0 flex-1 text-xs sm:text-[13px] font-semibold text-[#E05A2B] bg-transparent focus:outline-none cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed truncate"
        >
          {TARGET_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label} ({l.native})
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-xl bg-[#FFF8F0]/88 border-b border-orange-100/70">
      <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-4">
          <div className="flex items-center justify-between gap-2 md:shrink-0">
            {brandBlock}
            <div className="md:hidden">{statusBlock}</div>
          </div>

          {!hideBridge && (
            <div className="flex-1 flex md:justify-center min-w-0">{bridgePill}</div>
          )}

          <div className="hidden md:flex md:justify-end md:shrink-0">{statusBlock}</div>
        </div>
      </div>
    </header>
  );
};
