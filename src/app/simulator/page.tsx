"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Blocks, CalendarClock, Code2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SecurityBanner } from "@/components/layout/SecurityBanner";
import { SimulatorPanel } from "@/components/simulator/SimulatorPanel";
import {
  DEFAULT_SIMULATION_CONTEXT,
  serializeAstToDsl,
  type PatternRecord,
  type SimulationContext,
} from "@/lib/pattern-engine";
import { loadPatterns } from "@/lib/storage/pattern-store";

function SimulatorWorkspace() {
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const [patterns, setPatterns] = useState<PatternRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [context, setContext] = useState<SimulationContext>(DEFAULT_SIMULATION_CONTEXT);

  useEffect(() => {
    const loaded = loadPatterns();
    setPatterns(loaded);
    if (queryId && loaded.some((p) => p.id === queryId)) {
      setSelectedId(queryId);
    } else if (loaded[0]) {
      setSelectedId(loaded[0].id);
    }
  }, [queryId]);

  const activePattern = patterns.find((p) => p.id === selectedId) ?? patterns[0];

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <SecurityBanner />

      <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-base font-bold text-white">Pattern Simulation Sandbox</h1>
          <p className="text-xs text-slate-400">
            Select any saved pattern and test edge cases like Friday switches, midnight wrap, or leap years.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={activePattern?.id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-medium text-slate-100 focus:border-sky-400 focus:outline-none"
          >
            {patterns.map((pat) => (
              <option key={pat.id} value={pat.id}>
                {pat.name} (v{pat.currentVersion} · {pat.status})
              </option>
            ))}
          </select>

          {activePattern && (
            <Link
              href={`/studio?id=${activePattern.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25"
            >
              <Blocks className="h-3.5 w-3.5" />
              Edit in Studio
            </Link>
          )}
        </div>
      </div>

      {/* Quick Scenario Tests */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/60 px-4 py-3 text-xs">
        <span className="flex items-center gap-1.5 font-semibold text-slate-300">
          <CalendarClock className="h-3.5 w-3.5 text-indigo-400" />
          Scenario Presets:
        </span>
        <button
          type="button"
          onClick={() =>
            setContext((c) => ({ ...c, date: "2026-12-04", time: "16:30:00" }))
          }
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-sky-400"
        >
          Friday Afternoon (Dec 4, 2026)
        </button>
        <button
          type="button"
          onClick={() =>
            setContext((c) => ({ ...c, date: "2026-12-01", time: "00:05:09" }))
          }
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-sky-400"
        >
          Midnight Leading Zeros (00:05:09)
        </button>
        <button
          type="button"
          onClick={() =>
            setContext((c) => ({ ...c, date: "2028-02-29", time: "23:59:59" }))
          }
          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-sky-400"
        >
          Leap Day (Feb 29, 2028)
        </button>
      </div>

      {activePattern && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <SimulatorPanel
              ast={activePattern.ast}
              context={context}
              onChangeContext={setContext}
            />
          </div>

          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <Code2 className="h-4 w-4 text-sky-400" />
                  Compiled Pattern DSL
                </span>
                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                  v{activePattern.currentVersion}
                </span>
              </div>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-black/45 p-3 font-mono text-[11px] leading-relaxed text-sky-200">
                {serializeAstToDsl(activePattern.ast)}
              </pre>
              <p className="text-[11px] text-slate-400">{activePattern.description}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function SimulatorPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-6xl px-6 py-12 text-sm text-slate-400">
            Loading Simulator...
          </div>
        }
      >
        <SimulatorWorkspace />
      </Suspense>
    </AppShell>
  );
}
