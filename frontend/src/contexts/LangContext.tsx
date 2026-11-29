import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  type AppLang,
  SUPPORTED_LANGS,
  UI_STRINGS,
  getLangMeta,
} from "../i18n";

interface LangContextValue {
  appLang: AppLang;
  setAppLang: (lang: AppLang) => void;
  t: (key: string) => string;
}

const LangContext = createContext<LangContextValue>({
  appLang: "en",
  setAppLang: () => undefined,
  t: (k) => k,
});

function injectFont(fontUrl: string) {
  if (typeof document === "undefined") return;
  if (document.querySelector(`link[href="${fontUrl}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = fontUrl;
  document.head.appendChild(link);
}

function applyFont(lang: AppLang) {
  if (typeof document === "undefined") return;
  const meta = getLangMeta(lang);
  injectFont(meta.fontUrl);
  document.documentElement.style.fontFamily = `'${meta.font}', 'Plus Jakarta Sans', system-ui, sans-serif`;
  document.documentElement.lang = meta.bcp47;
}

function getSavedLang(): AppLang | null {
  try {
    const v = localStorage.getItem("saathi_lang");
    if (v && ["en", "hi", "te", "ta", "kn"].includes(v)) {
      return v as AppLang;
    }
  } catch {
    // ignore
  }
  return null;
}

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [appLang, setAppLangState] = useState<AppLang>(() => getSavedLang() ?? "en");

  const setAppLang = useCallback((lang: AppLang) => {
    setAppLangState(lang);
    try {
      localStorage.setItem("saathi_lang", lang);
    } catch {
      // ignore
    }
    applyFont(lang);
  }, []);

  useEffect(() => {
    // Always keep Plus Jakarta Sans base loaded, plus active script font
    injectFont(
      "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
    );
    applyFont(appLang);
  }, [appLang]);

  const t = useCallback(
    (key: string): string => {
      return UI_STRINGS[appLang]?.[key] ?? UI_STRINGS.en?.[key] ?? key;
    },
    [appLang]
  );

  const value = useMemo(() => ({ appLang, setAppLang, t }), [appLang, setAppLang, t]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

export function useLang() {
  return useContext(LangContext);
}

export { SUPPORTED_LANGS };
