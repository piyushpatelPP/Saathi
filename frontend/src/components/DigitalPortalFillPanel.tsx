import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Server, Check } from "lucide-react";
import type { DigitalPortalField } from "../types";
import { useLang } from "../contexts/LangContext";

interface Props {
  fields: DigitalPortalField[];
}

export function DigitalPortalFillPanel({ fields }: Props) {
  const { t } = useLang();
  const [displayedFields, setDisplayedFields] = useState<DigitalPortalField[]>([]);

  useEffect(() => {
    setDisplayedFields(fields.filter(Boolean));
  }, [fields]);

  const totalFields = displayedFields[0]?.total || 10;

  return (
    <div className="bg-[#18181B] rounded-2xl p-5 max-w-lg w-full mx-auto shadow-xl border border-white/10">
      <div className="flex items-center gap-2 mb-4">
        <Server className="w-4 h-4 text-[#E05A2B]" />
        <span className="text-white/85 text-xs font-semibold tracking-wide uppercase">
          {t("portal_panel_title")}
        </span>
        <div className="ml-auto flex gap-1">
          {[0, 1, 2].map((i) => (
            <motion.div
              key={i}
              className="w-1.5 h-1.5 rounded-full bg-[#E05A2B]"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <AnimatePresence>
          {displayedFields.map((f) => (
            <motion.div
              key={f.index}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.28 }}
              className="flex gap-3 items-start bg-white/5 rounded-xl px-3 py-2"
            >
              <span className="text-white/45 text-[11px] w-28 shrink-0 pt-0.5 font-medium">
                {f.field}
              </span>
              <span className="text-white text-xs font-medium flex-1 font-mono break-words">
                {f.value}
              </span>
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="w-4 h-4 rounded-full bg-emerald-500 flex items-center justify-center shrink-0 mt-0.5"
              >
                <Check className="w-2.5 h-2.5 text-white" />
              </motion.div>
            </motion.div>
          ))}
        </AnimatePresence>

        {displayedFields.length === 0 && (
          <div className="text-white/40 text-xs text-center py-6">
            {t("portal_translating")}
          </div>
        )}
      </div>

      {displayedFields.length > 0 && (
        <div className="mt-4">
          <div className="bg-white/10 rounded-full h-1.5 overflow-hidden">
            <motion.div
              className="h-full bg-[#E05A2B] rounded-full"
              animate={{ width: `${Math.min(100, (displayedFields.length / totalFields) * 100)}%` }}
              transition={{ duration: 0.35 }}
            />
          </div>
          <p className="text-white/45 text-[10px] mt-1.5 text-right font-mono">
            {displayedFields.length} / {totalFields} {t("fields_filled")}
          </p>
        </div>
      )}
    </div>
  );
}
