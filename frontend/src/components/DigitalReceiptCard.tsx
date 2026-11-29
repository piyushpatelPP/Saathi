import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Phone,
  Share2,
  Volume2,
  ArrowLeft,
} from "lucide-react";
import type { DigitalReceipt } from "../types";
import { useLang } from "../contexts/LangContext";

interface Props {
  receipt: DigitalReceipt;
  photoDataUrl?: string | null;
  onReplayConfirmation?: () => void;
  onFileAnother: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

export function DigitalReceiptCard({
  receipt,
  photoDataUrl,
  onReplayConfirmation,
  onFileAnother,
}: Props) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const [portalOpened, setPortalOpened] = useState(false);
  const [qrSvg, setQrSvg] = useState<string>("");

  const portalUrl = receipt.portal_url || "https://pgportal.gov.in/";
  const resolvedPhotoUrl = photoDataUrl || receipt.attached_photo_data_url || null;

  const formalPetitionText = `Tracking ID: ${receipt.tracking_id}\nPortal: ${receipt.portal_name}\nDepartment: ${receipt.department}\nWard / Landmark: ${receipt.ward_landmark}${receipt.gps_lat && receipt.gps_lng ? `\nGPS: ${receipt.gps_lat.toFixed(5)}, ${receipt.gps_lng.toFixed(5)}` : ""}\n\nSubject: ${receipt.formal_subject}\n\n${receipt.formal_description}`;

  useEffect(() => {
    const qrPayload = JSON.stringify({
      id: receipt.tracking_id,
      dept: receipt.department,
      portal: portalUrl,
      filed: receipt.submitted_at_iso,
    });
    QRCode.toString(qrPayload, {
      type: "svg",
      width: 72,
      margin: 1,
      color: { dark: "#18181B", light: "#FFFFFF" },
    })
      .then(setQrSvg)
      .catch(() => setQrSvg(""));
  }, [receipt.tracking_id, receipt.department, receipt.submitted_at_iso, portalUrl]);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(formalPetitionText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenOfficialPortal = async () => {
    try {
      await navigator.clipboard.writeText(formalPetitionText);
    } catch {
      // ignore clipboard restrictions
    }
    setPortalOpened(true);
    setTimeout(() => setPortalOpened(false), 3000);
    window.open(portalUrl, "_blank", "noopener,noreferrer");
  };

  const handleDownload = () => {
    const gpsRow =
      receipt.gps_lat && receipt.gps_lng
        ? `<tr><td>GPS Coordinates</td><td>${receipt.gps_lat.toFixed(5)}, ${receipt.gps_lng.toFixed(5)}</td></tr>`
        : "";
    const qrBlock = qrSvg
      ? `<div style="width:88px;height:88px;border-radius:8px;border:1px solid #E6E4DD;padding:4px;background:#fff">${qrSvg}</div>`
      : "";
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Saathi Citizen Grievance Receipt — ${receipt.tracking_id}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; max-width: 560px; margin: 32px auto; padding: 24px; color: #18181B; background: #FAF9F6; }
  .card { background: #fff; border: 2px solid #E05A2B; border-radius: 18px; padding: 24px; box-shadow: 0 8px 28px rgba(0,0,0,0.06); }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px dashed #E6E4DD; padding-bottom: 16px; margin-bottom: 16px; }
  h1 { color: #E05A2B; font-size: 18px; margin: 0 0 4px 0; }
  .sub { color: #71717A; font-size: 12px; margin: 0; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; }
  td { padding: 7px 0; vertical-align: top; border-bottom: 1px solid #F4F4F5; }
  td:first-child { color: #52525B; width: 36%; font-weight: 600; }
  .petition { background: #FFF7ED; border: 1px solid #FED7AA; border-radius: 12px; padding: 14px; margin-top: 16px; font-size: 13px; line-height: 1.5; }
  .foot { color: #71717A; font-size: 11px; margin-top: 16px; text-align: center; }
</style></head>
<body>
  <div class="card">
    <div class="head">
      <div>
        <h1>Citizen Grievance Acknowledgement Slip</h1>
        <p class="sub">Official Digital Submission via Saathi</p>
      </div>
      ${qrBlock}
    </div>
    <table>
      <tr><td>Tracking ID</td><td><strong>${receipt.tracking_id}</strong></td></tr>
      <tr><td>Portal</td><td>${receipt.portal_name}</td></tr>
      <tr><td>Department</td><td>${receipt.department}</td></tr>
      <tr><td>Location / Ward</td><td>${receipt.ward_landmark}</td></tr>
      ${gpsRow}
      <tr><td>Expected Timeline</td><td>${receipt.expected_timeline}</td></tr>
      <tr><td>Helpline</td><td>${receipt.helpline || "1902"}</td></tr>
      <tr><td>Filed At</td><td>${formatDate(receipt.submitted_at_iso)}</td></tr>
    </table>
    <div class="petition">
      <strong>${receipt.formal_subject}</strong>
      <p style="margin:8px 0 0 0">${receipt.formal_description}</p>
    </div>
    <p class="foot">Keep this Tracking ID (${receipt.tracking_id}) for reference · Portal: ${portalUrl}</p>
  </div>
</body></html>`;
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `saathi-receipt-${receipt.tracking_id}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const share = async () => {
    const text = `Saathi Official Grievance Receipt\nTracking ID: ${receipt.tracking_id}\n${receipt.formal_subject}\nDepartment: ${receipt.department}\nExpected Resolution: ${receipt.expected_timeline}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Saathi Receipt ${receipt.tracking_id}`, text });
      } catch {
        // User cancelled share
      }
    } else {
      copyText();
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white/95 backdrop-blur-sm rounded-2xl border border-[#E6E4DD] shadow-lg p-5 sm:p-6 max-w-lg w-full mx-auto"
    >
      {/* Success badge */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-500" />
          <span className="text-emerald-700 font-semibold text-sm">{t("receipt_badge")}</span>
        </div>
        {receipt.dispatch_status?.webhook === "sent" && (
          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            Webhook Dispatched
          </span>
        )}
      </div>

      {/* Tracking ID + QR verification badge */}
      <div className="bg-[#18181B] rounded-2xl p-4 mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-white/45 text-[10px] uppercase tracking-wider">{t("tracking_id")}</p>
          <p className="text-white font-mono font-bold text-lg tracking-wider truncate">
            {receipt.tracking_id}
          </p>
          <div className="mt-2 flex items-center gap-3 flex-wrap">
            <div>
              <p className="text-white/45 text-[9px] uppercase tracking-wider">{t("timeline_label")}</p>
              <p className="text-[#E05A2B] text-xs font-semibold">{receipt.expected_timeline}</p>
            </div>
            {receipt.helpline && (
              <div className="flex items-center gap-1 text-white/80 text-xs font-mono">
                <Phone className="w-3 h-3 text-emerald-400" />
                {receipt.helpline}
              </div>
            )}
          </div>
        </div>

        {qrSvg && (
          <div
            className="bg-white p-1.5 rounded-xl shrink-0 shadow-sm w-[76px] h-[76px] flex items-center justify-center [&>svg]:w-full [&>svg]:h-full"
            aria-label="Scannable QR verification badge"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
        )}
      </div>

      {/* Portal info */}
      <div className="flex flex-col gap-1.5 mb-4 text-xs sm:text-sm">
        <div className="flex justify-between gap-4">
          <span className="text-[#18181B]/50">{t("portal_label")}</span>
          <span className="font-medium text-[#18181B] text-right">{receipt.portal_name}</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#18181B]/50">{t("department_label")}</span>
          <span className="font-medium text-[#18181B] text-right max-w-[240px]">
            {receipt.department}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#18181B]/50">{t("location_label")}</span>
          <span className="font-medium text-[#18181B] text-right max-w-[240px]">
            {receipt.ward_landmark}
          </span>
        </div>
        {typeof receipt.gps_lat === "number" &&
          typeof receipt.gps_lng === "number" &&
          (receipt.gps_lat !== 0 || receipt.gps_lng !== 0) && (
            <div className="flex justify-between gap-4">
              <span className="text-[#18181B]/50 flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#E05A2B]" />
                {t("gps_label")}
              </span>
              <span className="font-mono text-xs text-[#18181B] text-right">
                {receipt.gps_lat.toFixed(5)}, {receipt.gps_lng.toFixed(5)}
              </span>
            </div>
          )}
        <div className="flex justify-between gap-4">
          <span className="text-[#18181B]/50">{t("filed_at_label")}</span>
          <span className="font-medium text-[#18181B] text-right">
            {formatDate(receipt.submitted_at_iso)}
          </span>
        </div>
      </div>

      {/* Attached photo thumbnail if present */}
      {resolvedPhotoUrl && (
        <div className="mb-4 flex items-center gap-3 bg-[#F7F6F2] border border-[#E6E4DD] rounded-xl p-2.5">
          <img
            src={resolvedPhotoUrl}
            alt={receipt.attached_photo_name || "Attached evidence"}
            className="w-12 h-12 rounded-lg object-cover border border-[#E6E4DD] shrink-0"
          />
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#71717A]">
              Photo Evidence
            </p>
            <p className="text-xs font-medium text-[#18181B] truncate">
              {receipt.attached_photo_name || "evidence.jpg"}
            </p>
          </div>
        </div>
      )}

      {/* Formal subject & description */}
      <div className="bg-orange-50/80 border border-orange-100 rounded-xl p-3.5 mb-4">
        <p className="text-[11px] font-semibold text-[#E05A2B] uppercase tracking-wide mb-1">
          {t("formal_petition_label")}
        </p>
        <p className="text-sm font-semibold text-[#18181B] mb-1">{receipt.formal_subject}</p>
        {receipt.formal_description && (
          <p className="text-xs text-[#18181B]/75 leading-relaxed">
            {receipt.formal_description}
          </p>
        )}
      </div>

      {/* Native spoken confirmation */}
      {receipt.spoken_confirmation && (
        <div className="bg-zinc-50 border border-[#E6E4DD] rounded-xl p-3 mb-4 text-xs text-[#18181B]/80">
          <span className="font-semibold text-[#18181B]">{t("spoken_confirmation_label")}: </span>
          {receipt.spoken_confirmation}
        </div>
      )}

      {/* Primary Govt Portal Handoff & Receipt Download */}
      <div className="flex flex-col sm:flex-row gap-2 mb-3">
        <button
          type="button"
          onClick={handleOpenOfficialPortal}
          className="flex-1 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#18181B] text-white text-xs font-semibold hover:bg-zinc-800 transition cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#E05A2B]" />
          {portalOpened ? t("portal_copied_hint") : t("open_portal")}
        </button>
        <button
          type="button"
          onClick={handleDownload}
          className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#E6E4DD] bg-[#F7F6F2] text-[#18181B] text-xs font-semibold hover:bg-[#ECEAE3] transition cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#E05A2B]" />
          {t("download_receipt")}
        </button>
      </div>

      {/* Secondary Actions */}
      <div className="flex gap-2 flex-wrap">
        {onReplayConfirmation && (
          <button
            type="button"
            onClick={onReplayConfirmation}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E4DD] bg-white text-xs font-medium hover:bg-zinc-50 transition cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#E05A2B]" />
            {t("play_confirmation")}
          </button>
        )}
        <button
          type="button"
          onClick={copyText}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E4DD] bg-white text-xs font-medium hover:bg-zinc-50 transition cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5" />
          {copied ? t("copied_label") : t("copy_formal_text")}
        </button>
        <button
          type="button"
          onClick={share}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E6E4DD] bg-white text-xs font-medium hover:bg-zinc-50 transition cursor-pointer"
        >
          <Share2 className="w-3.5 h-3.5" />
          {t("share_receipt")}
        </button>
        <button
          type="button"
          onClick={onFileAnother}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E05A2B] text-white text-xs font-semibold hover:bg-[#c94e22] transition cursor-pointer ml-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t("file_another")}
        </button>
      </div>
    </motion.div>
  );
}
