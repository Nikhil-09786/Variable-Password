"use client";

import { History, RotateCcw, X } from "lucide-react";
import type { PatternVersion } from "@/lib/pattern-engine";

interface VersionHistoryDrawerProps {
  open: boolean;
  patternName: string;
  currentVersion: number;
  versions: PatternVersion[];
  onClose: () => void;
  onRestoreVersion: (versionNumber: number) => void;
}

export function VersionHistoryDrawer({
  open,
  patternName,
  currentVersion,
  versions,
  onClose,
  onRestoreVersion,
}: VersionHistoryDrawerProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0b1121] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <History className="h-4 w-4 text-sky-400" />
              Version History
            </h2>
            <p className="text-xs text-slate-400">{patternName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1">
          {versions.length === 0 ? (
            <p className="text-xs text-slate-500">
              Save this pattern first to start recording immutable version snapshots.
            </p>
          ) : (
            versions.map((ver) => (
              <div
                key={ver.version}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-sky-500/15 px-2 py-0.5 font-mono font-semibold text-sky-300">
                      v{ver.version}
                    </span>
                    {ver.version === currentVersion && (
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Current
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500">
                    {new Date(ver.createdAt).toLocaleString()}
                  </span>
                </div>

                <p className="text-slate-300">{ver.changeNote}</p>

                <pre className="overflow-x-auto rounded-lg border border-slate-800/80 bg-black/40 p-2 font-mono text-[10px] text-sky-200">
                  {ver.dsl}
                </pre>

                {ver.version !== currentVersion && (
                  <button
                    type="button"
                    onClick={() => onRestoreVersion(ver.version)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Restore as v{currentVersion + 1}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
