"use client";

import { Sparkles, X } from "lucide-react";
import { PATTERN_TEMPLATES, type PatternTemplate } from "@/lib/pattern-engine";

interface TemplatePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: PatternTemplate) => void;
}

export function TemplatePickerModal({
  open,
  onClose,
  onSelectTemplate,
}: TemplatePickerModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700 bg-[#0c1324] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold text-slate-100">Pattern Templates</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PATTERN_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                onSelectTemplate(tpl);
                onClose();
              }}
              className="flex flex-col items-start rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 text-left transition hover:border-sky-400/60 hover:bg-slate-900"
            >
              <span className="rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                {tpl.purpose}
              </span>
              <p className="mt-2 text-xs font-semibold text-slate-100">{tpl.name}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                {tpl.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
