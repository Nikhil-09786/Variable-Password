"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  Blocks,
  Copy,
  Download,
  Edit3,
  FlaskConical,
  History,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SecurityBanner } from "@/components/layout/SecurityBanner";
import { VersionHistoryDrawer } from "@/components/studio/VersionHistoryDrawer";
import {
  serializeAstToDsl,
  type PatternRecord,
  type PatternStatus,
} from "@/lib/pattern-engine";
import {
  deletePattern,
  duplicatePattern,
  loadPatterns,
  resetToSeededPatterns,
  restorePatternVersion,
  updatePatternMetadata,
} from "@/lib/storage/pattern-store";

export default function MyPatternsPage() {
  const [patterns, setPatterns] = useState<PatternRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<"all" | PatternStatus>("all");
  const [search, setSearch] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [historyPattern, setHistoryPattern] = useState<PatternRecord | null>(null);

  useEffect(() => {
    setPatterns(loadPatterns());
  }, []);

  const refresh = () => setPatterns(loadPatterns());

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patterns.filter((p) => {
      if (filterStatus !== "all" && p.status !== filterStatus) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.purpose.toLowerCase().includes(q)
      );
    });
  }, [patterns, filterStatus, search]);

  const handleRenameSubmit = (id: string) => {
    updatePatternMetadata(id, { name: renameValue });
    setRenamingId(null);
    refresh();
  };

  const handleStatusChange = (id: string, status: PatternStatus) => {
    updatePatternMetadata(id, { status });
    refresh();
  };

  const handleDuplicate = (id: string) => {
    duplicatePattern(id);
    refresh();
  };

  const handleDelete = (id: string) => {
    deletePattern(id);
    refresh();
  };

  const handleExportJson = (pattern: PatternRecord) => {
    const blob = new Blob([JSON.stringify(pattern, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${pattern.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-v${pattern.currentVersion}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <SecurityBanner compact />

        <div className="flex flex-col gap-4 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-lg font-bold text-white">My Patterns</h1>
            <p className="text-xs text-slate-400">
              Manage personal, banking, work, and backup pattern configurations with version snapshots.
              Stored locally in Phase 1; synced to Supabase RLS in Phase 2.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPatterns(resetToSeededPatterns())}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restore Starter Templates
            </button>
            <Link
              href="/studio"
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20 hover:brightness-110"
            >
              <Plus className="h-3.5 w-3.5" />
              Create New Pattern
            </Link>
          </div>
        </div>

        {/* Search & Status Filters */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(["all", "active", "draft", "archived"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setFilterStatus(status)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition ${
                  filterStatus === status
                    ? "border border-sky-500/40 bg-sky-500/15 text-sky-200"
                    : "border border-slate-800 bg-slate-950/70 text-slate-400 hover:text-slate-200"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter patterns..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Patterns Grid */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-950/50 p-10 text-center text-sm text-slate-400">
            No patterns match your filter. Create a new pattern in the Studio!
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((pat) => (
              <div
                key={pat.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-5 shadow-lg"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      {renamingId === pat.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            className="w-full rounded-lg border border-sky-400 bg-slate-950 px-2.5 py-1 text-sm font-semibold text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleRenameSubmit(pat.id)}
                            className="rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-semibold text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <h2 className="text-sm font-bold text-slate-100">{pat.name}</h2>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingId(pat.id);
                              setRenameValue(pat.name);
                            }}
                            className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                            title="Rename pattern"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="rounded bg-indigo-500/15 px-2 py-0.5 font-semibold uppercase text-indigo-300">
                          {pat.purpose}
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 font-semibold uppercase ${
                            pat.status === "active"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : pat.status === "archived"
                              ? "bg-slate-800 text-slate-400"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {pat.status}
                        </span>
                        <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-slate-400">
                          v{pat.currentVersion} · {pat.id}
                        </span>
                      </div>
                    </div>

                    <select
                      aria-label={`Status for ${pat.name}`}
                      value={pat.status}
                      onChange={(e) =>
                        handleStatusChange(pat.id, e.target.value as PatternStatus)
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-slate-200"
                    >
                      <option value="draft">Draft</option>
                      <option value="active">Active</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <p className="text-xs text-slate-400">
                    {pat.description || "No description provided."}
                  </p>

                  <pre className="overflow-x-auto rounded-xl border border-slate-800/80 bg-black/40 p-2.5 font-mono text-[11px] text-sky-200">
                    {serializeAstToDsl(pat.ast)}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/studio?id=${pat.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                    >
                      <Blocks className="h-3 w-3" />
                      Edit
                    </Link>
                    <Link
                      href={`/simulator?id=${pat.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-sky-400"
                    >
                      <FlaskConical className="h-3 w-3" />
                      Simulate
                    </Link>
                    <button
                      type="button"
                      onClick={() => setHistoryPattern(pat)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-indigo-400"
                    >
                      <History className="h-3 w-3" />
                      Versions ({pat.versions.length})
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleDuplicate(pat.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-sky-200"
                      title="Duplicate pattern"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleStatusChange(
                          pat.id,
                          pat.status === "archived" ? "draft" : "archived"
                        )
                      }
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                      title={pat.status === "archived" ? "Unarchive" : "Archive"}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportJson(pat)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-emerald-300"
                      title="Export JSON"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(pat.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                      title="Delete pattern"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <VersionHistoryDrawer
        open={Boolean(historyPattern)}
        patternName={historyPattern?.name ?? ""}
        currentVersion={historyPattern?.currentVersion ?? 1}
        versions={historyPattern?.versions ?? []}
        onClose={() => setHistoryPattern(null)}
        onRestoreVersion={(verNum) => {
          if (!historyPattern) return;
          const updated = restorePatternVersion(historyPattern.id, verNum);
          refresh();
          if (updated) setHistoryPattern(updated);
        }}
      />
    </AppShell>
  );
}
