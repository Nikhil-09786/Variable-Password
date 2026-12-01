"use client";

import { useMemo, useState } from "react";
import { Calendar, Clock, Cpu, GitBranch, Plus, Search, Type } from "lucide-react";
import {
  VARIABLE_LIBRARY,
  type VariableCategory,
  type VariableDefinition,
  type VariableId,
} from "@/lib/pattern-engine";

interface VariableLibraryPanelProps {
  onAddVariable: (variableId: VariableId) => void;
  onAddConstant: () => void;
  onAddConditional: () => void;
}

const CATEGORIES: Array<{ id: "all" | VariableCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "time", label: "Time" },
  { id: "date", label: "Date" },
  { id: "advanced", label: "Advanced" },
];

function CategoryIcon({ category }: { category: VariableCategory }) {
  if (category === "time") return <Clock className="h-3.5 w-3.5 text-sky-400" />;
  if (category === "date") return <Calendar className="h-3.5 w-3.5 text-indigo-400" />;
  return <Cpu className="h-3.5 w-3.5 text-emerald-400" />;
}

export function VariableLibraryPanel({
  onAddVariable,
  onAddConstant,
  onAddConditional,
}: VariableLibraryPanelProps) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<"all" | VariableCategory>("all");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VARIABLE_LIBRARY.filter((v) => {
      if (category !== "all" && v.category !== category) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  const handleDragStart = (e: React.DragEvent, variable: VariableDefinition) => {
    e.dataTransfer.setData("application/x-uvas-variable", variable.id);
    e.dataTransfer.effectAllowed = "copy";
  };

  return (
    <aside className="flex flex-col gap-3 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 shadow-xl shadow-slate-950/50">
      <div>
        <h2 className="text-sm font-semibold text-slate-100">Variable &amp; Logic Library</h2>
        <p className="text-xs text-slate-400">
          Click or drag variables onto the Pattern Canvas.
        </p>
      </div>

      {/* Special Building Blocks */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onAddConditional}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
        >
          <GitBranch className="h-3.5 w-3.5" />
          + IF / ELSE
        </button>
        <button
          type="button"
          onClick={onAddConstant}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-sky-500/50"
        >
          <Type className="h-3.5 w-3.5" />
          + Constant
        </button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search variables..."
          className="w-full rounded-xl border border-slate-800 bg-slate-950/90 py-2 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
        />
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
              category === cat.id
                ? "border border-sky-500/40 bg-sky-500/15 text-sky-200"
                : "border border-transparent bg-slate-900/70 text-slate-400 hover:text-slate-200"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Variable Cards */}
      <div className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
        {filtered.map((variable) => (
          <div
            key={variable.id}
            draggable
            onDragStart={(e) => handleDragStart(e, variable)}
            className="group rounded-xl border border-slate-800/80 bg-slate-950/75 p-2.5 transition hover:border-sky-500/45 hover:bg-slate-900/80 cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <CategoryIcon category={variable.category} />
                <div>
                  <p className="text-xs font-semibold text-slate-100">{variable.name}</p>
                  <p className="font-mono text-[10px] text-slate-500">
                    {variable.id} · {variable.dataType} · ex:{" "}
                    <span className="text-sky-300">{variable.exampleOutput}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onAddVariable(variable.id)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 hover:border-sky-400 hover:bg-sky-500/20 hover:text-sky-200"
                title={`Add ${variable.name}`}
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 text-[11px] leading-snug text-slate-400">
              {variable.description}
            </p>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="py-4 text-center text-xs text-slate-500">
            No matching variables found.
          </p>
        )}
      </div>
    </aside>
  );
}
