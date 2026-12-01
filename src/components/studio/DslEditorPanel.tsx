"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Code2, RefreshCw } from "lucide-react";
import { parseExpressionDsl, serializeAstToDsl, type PatternAst } from "@/lib/pattern-engine";

interface DslEditorPanelProps {
  ast: PatternAst;
  onApplyAst: (nextAst: PatternAst) => void;
}

export function DslEditorPanel({ ast, onApplyAst }: DslEditorPanelProps) {
  const canonicalDsl = serializeAstToDsl(ast);
  const [draft, setDraft] = useState(canonicalDsl);
  const [error, setError] = useState<string | null>(null);
  const [appliedFlash, setAppliedFlash] = useState(false);

  useEffect(() => {
    setDraft(canonicalDsl);
    setError(null);
  }, [canonicalDsl]);

  const handleApply = () => {
    const parsed = parseExpressionDsl(draft, ast.joinSeparator);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    onApplyAst(parsed.ast);
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1500);
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 shadow-xl shadow-slate-950/50 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <Code2 className="h-4 w-4 text-sky-400" />
            Restricted Expression Language (Structured DSL)
          </h3>
          <p className="text-[11px] text-slate-400">
            Validated AST grammar only — arbitrary JavaScript or Python is strictly blocked.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setDraft(canonicalDsl);
              setError(null);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
          >
            <RefreshCw className="h-3 w-3" />
            Sync from Visual
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/20 px-3 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/30"
          >
            {appliedFlash ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : null}
            Apply DSL to Canvas
          </button>
        </div>
      </div>

      <textarea
        rows={5}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        spellCheck={false}
        className="w-full rounded-xl border border-slate-800 bg-black/45 p-3 font-mono text-xs leading-relaxed text-sky-200 focus:border-sky-400 focus:outline-none"
        placeholder='Example: IF DAY_OF_WEEK = "Friday" THEN TIME + DATE ELSE MONTH + TIME END'
      />

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      <div className="text-[11px] text-slate-500">
        Syntax tips: <code className="text-slate-300">TIME + DATE + MONTH</code> ·{" "}
        <code className="text-slate-300">FIRST_CHAR(DAY) + REVERSE(DATE)</code> ·{" "}
        <code className="text-slate-300">MONTH@roman</code> ·{" "}
        <code className="text-slate-300">IF HOUR &gt;= 12 THEN TIME@24h_compact ELSE TIME@12h_compact END</code>
      </div>
    </div>
  );
}
