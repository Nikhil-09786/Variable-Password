"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  GitBranch,
  Globe,
  Layers,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  COMMON_TIMEZONES,
  evaluatePattern,
  type PatternAst,
  type SimulationContext,
} from "@/lib/pattern-engine";

interface SimulatorPanelProps {
  ast: PatternAst;
  context: SimulationContext;
  onChangeContext: (next: SimulationContext) => void;
  compact?: boolean;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toIsoTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export function SimulatorPanel({
  ast,
  context,
  onChangeContext,
  compact = false,
}: SimulatorPanelProps) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"trace" | "variables" | "conditions">("trace");

  const result = useMemo(() => evaluatePattern(ast, context), [ast, context]);

  const applyPreset = (preset: "now" | "yesterday" | "tomorrow" | "reference") => {
    if (preset === "reference") {
      onChangeContext({
        ...context,
        date: "2026-12-01",
        time: "16:30:45",
      });
      return;
    }
    const base = new Date();
    if (preset === "yesterday") base.setDate(base.getDate() - 1);
    if (preset === "tomorrow") base.setDate(base.getDate() + 1);
    onChangeContext({
      ...context,
      date: toIsoDate(base),
      time: toIsoTime(base),
    });
  };

  const handleCopy = async () => {
    if (!result.output) return;
    try {
      await navigator.clipboard.writeText(result.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failure in restricted contexts
    }
  };

  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 shadow-xl shadow-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Sparkles className="h-4 w-4 text-sky-400" />
            Pattern Simulator
          </h2>
          <p className="text-xs text-slate-400">
            Test with custom dates, times, and time zones. No production keys or signatures.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyPreset("now")}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-200"
          >
            Current Time
          </button>
          <button
            type="button"
            onClick={() => applyPreset("yesterday")}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-200"
          >
            Yesterday
          </button>
          <button
            type="button"
            onClick={() => applyPreset("tomorrow")}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-500/50 hover:text-sky-200"
          >
            Tomorrow
          </button>
          <button
            type="button"
            onClick={() => applyPreset("reference")}
            className="rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/20"
          >
            Dec 1, 2026 16:30
          </button>
        </div>
      </div>

      {/* Simulation Context Inputs */}
      <div className={`grid gap-3 ${compact ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-3"}`}>
        <label className="flex flex-col gap-1 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-300">
            <Calendar className="h-3.5 w-3.5 text-sky-400" />
            Simulation Date
          </span>
          <input
            type="date"
            value={context.date}
            onChange={(e) => onChangeContext({ ...context, date: e.target.value })}
            className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-300">
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            Simulation Time (24h)
          </span>
          <input
            type="time"
            step="1"
            value={context.time}
            onChange={(e) => onChangeContext({ ...context, time: e.target.value })}
            className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="flex items-center gap-1.5 font-medium text-slate-300">
            <Globe className="h-3.5 w-3.5 text-sky-400" />
            Time Zone
          </span>
          <select
            value={context.timezone}
            onChange={(e) => onChangeContext({ ...context, timezone: e.target.value })}
            className="rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
          >
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Advanced Context Controls */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 sm:grid-cols-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-slate-400">Session Counter</span>
          <input
            type="number"
            min={0}
            max={999999}
            value={context.sessionCounter}
            onChange={(e) =>
              onChangeContext({
                ...context,
                sessionCounter: Math.max(0, Number(e.target.value) || 0),
              })
            }
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-slate-400">Default User Constant</span>
          <input
            type="text"
            maxLength={32}
            value={context.userConstant}
            onChange={(e) => onChangeContext({ ...context, userConstant: e.target.value })}
            placeholder="e.g. UVAS"
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
          />
        </label>

        <div className="flex flex-col justify-between gap-1 text-xs">
          <label className="flex items-center gap-2 font-medium text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={context.allowDeviceContext}
              onChange={(e) =>
                onChangeContext({ ...context, allowDeviceContext: e.target.checked })
              }
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-sky-500"
            />
            Allow Device Context (Opt-in)
          </label>
          <input
            type="text"
            maxLength={24}
            disabled={!context.allowDeviceContext}
            value={context.deviceContext}
            onChange={(e) => onChangeContext({ ...context, deviceContext: e.target.value })}
            placeholder="WEB"
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 disabled:opacity-45 focus:border-sky-400 focus:outline-none"
          />
        </div>
      </div>

      {/* Final Pattern Output Card */}
      <div className="rounded-xl border border-sky-500/30 bg-gradient-to-br from-slate-950 via-[#0d1830] to-indigo-950/40 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              Simulated Pattern Output
            </span>
            <span className="rounded-md border border-slate-700 bg-slate-900/90 px-2 py-0.5 font-mono text-[10px] uppercase text-slate-300">
              Type: {result.outputType}
            </span>
            <span className="text-[10px] text-slate-400">{result.durationMs} ms</span>
          </div>
          <button
            type="button"
            disabled={!result.ok || !result.output}
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-sky-400 disabled:opacity-40"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy Preview"}
          </button>
        </div>

        {result.ok ? (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-black/35 px-4 py-3">
            <code className="break-all font-mono text-xl font-bold tracking-wider text-emerald-300 sm:text-2xl">
              {result.output || "(empty output — add blocks)"}
            </code>
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          </div>
        ) : (
          <div className="mt-3 space-y-2 rounded-lg border border-rose-500/40 bg-rose-950/30 p-3">
            {result.errors.map((err, i) => (
              <div key={i} className="flex items-start gap-2 text-xs text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div>
                  <span className="font-mono font-semibold text-rose-300">[{err.code}]</span>{" "}
                  <span>{err.message}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
          <span>
            Preview only — predictable variable outputs do not authenticate an account without cryptographic verification.
          </span>
        </div>
      </div>

      {/* Inspection Tabs */}
      <div>
        <div className="flex flex-wrap gap-1 border-b border-slate-800 pb-2">
          <button
            type="button"
            onClick={() => setActiveTab("trace")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              activeTab === "trace"
                ? "bg-sky-500/15 text-sky-200 border border-sky-500/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Step Trace ({result.blockTraces.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("variables")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              activeTab === "variables"
                ? "bg-sky-500/15 text-sky-200 border border-sky-500/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Variable Snapshot ({Object.keys(result.variableSnapshots).length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("conditions")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              activeTab === "conditions"
                ? "bg-sky-500/15 text-sky-200 border border-sky-500/30"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            Conditions ({result.conditionTraces.length})
          </button>
        </div>

        <div className="mt-3 max-h-72 overflow-y-auto pr-1">
          {activeTab === "trace" && (
            <div className="space-y-2">
              {result.blockTraces.length === 0 ? (
                <p className="text-xs text-slate-500">No blocks evaluated yet.</p>
              ) : (
                result.blockTraces.map((trace, i) => (
                  <div
                    key={`${trace.blockId}_${i}`}
                    className="rounded-xl border border-slate-800/90 bg-slate-950/70 p-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-slate-200">
                        #{i + 1} {trace.label}
                      </span>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="text-slate-400">
                          init: <span className="text-sky-300">{trace.initialValue.raw}</span>
                        </span>
                        <span className="text-slate-600">→</span>
                        <span className="text-emerald-300 font-semibold">
                          final: {trace.finalValue.raw}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {trace.finalValue.type}
                        </span>
                      </div>
                    </div>
                    {trace.steps.length > 0 && (
                      <div className="mt-2 space-y-1 border-t border-slate-800/70 pt-2">
                        {trace.steps.map((step, sIdx) => (
                          <div
                            key={sIdx}
                            className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-400"
                          >
                            <span className="text-indigo-300">{step.label}</span>
                            <span>
                              &quot;{step.input.raw}&quot; → &quot;
                              <span className="text-slate-200">{step.output.raw}</span>&quot; (
                              {step.output.type})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "variables" && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {Object.values(result.variableSnapshots).length === 0 ? (
                <p className="text-xs text-slate-500">No variables evaluated in the active branch.</p>
              ) : (
                Object.values(result.variableSnapshots).map((snap) =>
                  snap ? (
                    <div
                      key={snap.variableId}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2 text-xs"
                    >
                      <div>
                        <p className="font-medium text-slate-200">{snap.name}</p>
                        <p className="font-mono text-[10px] text-slate-500">
                          {snap.variableId} @ {snap.formatId}
                        </p>
                      </div>
                      <div className="text-right">
                        <code className="font-mono text-sm font-semibold text-sky-300">
                          {snap.value.raw}
                        </code>
                        <p className="font-mono text-[10px] text-slate-400">{snap.value.type}</p>
                      </div>
                    </div>
                  ) : null
                )
              )}
            </div>
          )}

          {activeTab === "conditions" && (
            <div className="space-y-2">
              {result.conditionTraces.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No conditional branches in this pattern. Add an IF/ELSE block in Pattern Studio to test conditional routing.
                </p>
              ) : (
                result.conditionTraces.map((ct, idx) => (
                  <div
                    key={`${ct.blockId}_${idx}`}
                    className={`rounded-xl border p-2.5 text-xs ${
                      ct.matched
                        ? "border-emerald-500/35 bg-emerald-950/20"
                        : "border-slate-800 bg-slate-950/60"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-200">{ct.branchLabel}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          ct.matched
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {ct.matched ? "Executed" : "Skipped"}
                      </span>
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-sky-300">{ct.expressionText}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">{ct.details}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
