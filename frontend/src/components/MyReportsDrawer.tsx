import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, X, Loader2, ExternalLink, MapPin, ArrowLeft } from "lucide-react";
import type { GrievanceRecord } from "../types";
import { useLang } from "../contexts/LangContext";
import { DigitalReceiptCard } from "./DigitalReceiptCard";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onCountChange?: (count: number) => void;
}

const BACKEND_HTTP_BASE =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"
    ? `${window.location.protocol}//${window.location.hostname}:8000`
    : window.location.origin);

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

export function MyReportsDrawer({ isOpen, onClose, onCountChange }: Props) {
  const { t } = useLang();
  const [reports, setReports] = useState<GrievanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedReport, setSelectedReport] = useState<GrievanceRecord | null>(null);

  const loadReports = async () => {
    setLoading(true);
    let localList: GrievanceRecord[] = [];
    try {
      const raw = localStorage.getItem("saathi_my_reports");
      if (raw) localList = JSON.parse(raw) as GrievanceRecord[];
    } catch {
      // ignore storage errors
    }

    let remoteList: GrievanceRecord[] = [];
    try {
      const res = await fetch(`${BACKEND_HTTP_BASE}/api/grievances`);
      if (res.ok) {
        remoteList = (await res.json()) as GrievanceRecord[];
      }
    } catch {
      // ignore network fetch issue
    }

    const byId = new Map<string, GrievanceRecord>();
    for (const r of [...remoteList, ...localList]) {
      if (r && r.tracking_id && !byId.has(r.tracking_id)) {
        byId.set(r.tracking_id, r);
      }
    }
    const merged = Array.from(byId.values());
    setReports(merged);
    onCountChange?.(merged.length);
    setLoading(false);
  };

  useEffect(() => {
    if (!isOpen) {
      setSelectedReport(null);
    }
    loadReports();
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[45] flex justify-end">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setSelectedReport(null);
              onClose();
            }}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
          />

          {/* Drawer panel */}
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative z-10 w-full max-w-lg bg-[#FAF9F6] h-full shadow-2xl border-l border-[#E6E4DD] flex flex-col"
          >
            {/* Header */}
            <div className="px-5 py-4 bg-white border-b border-[#E6E4DD] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {selectedReport ? (
                  <button
                    type="button"
                    onClick={() => setSelectedReport(null)}
                    className="p-1.5 rounded-xl bg-[#F7F6F2] hover:bg-[#ECEAE3] text-[#18181B] cursor-pointer"
                    aria-label="Back to list"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                ) : (
                  <FileText className="w-5 h-5 text-[#E05A2B]" />
                )}
                <h2 className="text-base font-bold text-[#18181B]">
                  {selectedReport ? selectedReport.tracking_id : `${t("my_reports")} (${reports.length})`}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedReport(null);
                  onClose();
                }}
                aria-label={t("close_label")}
                className="p-2 rounded-full hover:bg-[#F7F6F2] text-[#52525B] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-4 saathi-scroll">
              {selectedReport ? (
                <DigitalReceiptCard
                  receipt={selectedReport}
                  onFileAnother={() => {
                    setSelectedReport(null);
                    onClose();
                  }}
                />
              ) : loading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 text-[#E05A2B] animate-spin" />
                </div>
              ) : reports.length === 0 ? (
                <div className="text-center py-16 px-4">
                  <FileText className="w-10 h-10 text-[#A1A1AA] mx-auto mb-3" />
                  <p className="text-sm font-medium text-[#52525B]">{t("no_reports_yet")}</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {reports.map((rep) => (
                    <div
                      key={rep.id || rep.tracking_id}
                      className="bg-white border border-[#E6E4DD] rounded-2xl p-4 shadow-2xs flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#18181B] text-white">
                          {rep.tracking_id}
                        </span>
                        <span className="text-[11px] text-[#71717A]">
                          {formatShortDate(rep.submitted_at_iso)}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-[#18181B] leading-snug">
                        {rep.formal_subject || rep.category}
                      </p>

                      <p className="text-xs text-[#52525B]">{rep.department}</p>

                      {rep.ward_landmark && (
                        <p className="text-[11px] text-[#71717A] flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#E05A2B] shrink-0" />
                          <span className="truncate">{rep.ward_landmark}</span>
                        </p>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-[#ECEAE3] mt-1">
                        <button
                          type="button"
                          onClick={() => setSelectedReport(rep)}
                          className="text-xs font-semibold text-[#E05A2B] hover:underline cursor-pointer"
                        >
                          {t("view_receipt")} →
                        </button>
                        {rep.portal_url && (
                          <a
                            href={rep.portal_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] hover:text-[#18181B]"
                          >
                            {rep.portal_name || t("portal_label")}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
