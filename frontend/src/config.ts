export const DEFAULT_BACKEND_URL = "https://saathi-production-559dafff.up.railway.app";

function resolveHttpBase(): string {
  const raw = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  if (raw === "same-origin") return "";
  if (raw) return raw.replace(/\/+$/, "");
  return DEFAULT_BACKEND_URL;
}

export const BACKEND_HTTP_BASE = resolveHttpBase();

export function getBackendWsBase(): string {
  const rawWs = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (rawWs) return rawWs.replace(/\/+$/, "");
  if (!BACKEND_HTTP_BASE) {
    const proto = window.location.protocol === "https:" ? "wss" : "ws";
    return `${proto}://${window.location.host}`;
  }
  return BACKEND_HTTP_BASE
    .replace(/^https:\/\//i, "wss://")
    .replace(/^http:\/\//i, "ws://");
}
