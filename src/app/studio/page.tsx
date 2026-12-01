"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  FilePlus2,
  History,
  Save,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SecurityBanner } from "@/components/layout/SecurityBanner";
import { SimulatorPanel } from "@/components/simulator/SimulatorPanel";
import { BlockInspector } from "@/components/studio/BlockInspector";
import { DslEditorPanel } from "@/components/studio/DslEditorPanel";
import {
  createConditionalBlock,
  createConstantBlock,
  createVariableBlock,
  PatternCanvas,
} from "@/components/studio/PatternCanvas";
import { TemplatePickerModal } from "@/components/studio/TemplatePickerModal";
import { VariableLibraryPanel } from "@/components/studio/VariableLibraryPanel";
import { VersionHistoryDrawer } from "@/components/studio/VersionHistoryDrawer";
import {
  DEFAULT_SIMULATION_CONTEXT,
  PATTERN_TEMPLATES,
  type PatternAst,
  type PatternBlock,
  type PatternPurpose,
  type PatternRecord,
  type PatternStatus,
  type PatternTemplate,
  type SimulationContext,
  type VariableId,
} from "@/lib/pattern-engine";
import {
  getPatternById,
  restorePatternVersion,
  savePattern,
} from "@/lib/storage/pattern-store";

function findBlockById(blocks: PatternBlock[], id: string | null): PatternBlock | null {
  if (!id) return null;
  for (const b of blocks) {
    if (b.id === id) return b;
    if (b.kind === "conditional") {
      for (const br of b.branches) {
        const found = findBlockById(br.blocks, id);
        if (found) return found;
      }
      const foundElse = findBlockById(b.elseBlocks, id);
      if (foundElse) return foundElse;
    }
  }
  return null;
}

function replaceBlockById(blocks: PatternBlock[], updated: PatternBlock): PatternBlock[] {
  return blocks.map((b) => {
    if (b.id === updated.id) return updated;
    if (b.kind === "conditional") {
      return {
        ...b,
        branches: b.branches.map((br) => ({
          ...br,
          blocks: replaceBlockById(br.blocks, updated),
        })),
        elseBlocks: replaceBlockById(b.elseBlocks, updated),
      };
    }
    return b;
  });
}

function PatternStudioWorkspace() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryId = searchParams.get("id");

  const [editingRecord, setEditingRecord] = useState<PatternRecord | null>(null);
  const [name, setName] = useState("My Custom Pattern");
  const [description, setDescription] = useState(
    "Dynamic pattern built with UVAS Pattern Studio."
  );
  const [purpose, setPurpose] = useState<PatternPurpose>("personal");
  const [status, setStatus] = useState<PatternStatus>("draft");
  const [changeNote, setChangeNote] = useState("");
  const [ast, setAst] = useState<PatternAst>(() =>
    structuredClone(PATTERN_TEMPLATES[0]!.ast)
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    PATTERN_TEMPLATES[0]!.ast.blocks[0]?.id ?? null
  );
  const [simContext, setSimContext] = useState<SimulationContext>(
    DEFAULT_SIMULATION_CONTEXT
  );

  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!queryId) return;
    const found = getPatternById(queryId);
    if (found) {
      setEditingRecord(found);
      setName(found.name);
      setDescription(found.description);
      setPurpose(found.purpose);
      setStatus(found.status);
      setAst(structuredClone(found.ast));
      setSelectedBlockId(found.ast.blocks[0]?.id ?? null);
    }
  }, [queryId]);

  const selectedBlock = findBlockById(ast.blocks, selectedBlockId);

  const handleAddVariable = (variableId: VariableId) => {
    const next = createVariableBlock(variableId);
    setAst((prev) => ({ ...prev, blocks: [...prev.blocks, next] }));
    setSelectedBlockId(next.id);
  };

  const handleAddConstant = () => {
    const next = createConstantBlock("-", "string");
    setAst((prev) => ({ ...prev, blocks: [...prev.blocks, next] }));
    setSelectedBlockId(next.id);
  };

  const handleAddConditional = () => {
    const next = createConditionalBlock();
    setAst((prev) => ({ ...prev, blocks: [...prev.blocks, next] }));
    setSelectedBlockId(next.id);
  };

  const handleSave = () => {
    const saved = savePattern({
      id: editingRecord?.id,
      name,
      description,
      purpose,
      status,
      ast,
      changeNote,
    });
    setEditingRecord(saved);
    setChangeNote("");
    setSaveMessage(`Saved "${saved.name}" (v${saved.currentVersion})`);
    setTimeout(() => setSaveMessage(null), 2500);
    if (!queryId || queryId !== saved.id) {
      router.replace(`/studio?id=${saved.id}`);
    }
  };

  const handleNewPattern = () => {
    setEditingRecord(null);
    setName("New Variable Pattern");
    setDescription("");
    setPurpose("personal");
    setStatus("draft");
    const first = createVariableBlock("current_time");
    setAst({ blocks: [first], joinSeparator: "" });
    setSelectedBlockId(first.id);
    router.replace("/studio");
  };

  const handleSelectTemplate = (tpl: PatternTemplate) => {
    const cloned = structuredClone(tpl.ast);
    setAst(cloned);
    setSelectedBlockId(cloned.blocks[0]?.id ?? null);
    if (!editingRecord) {
      setName(tpl.name.split(" — ")[0] ?? tpl.name);
      setDescription(tpl.description);
      setPurpose(tpl.purpose);
    }
  };

  const handleRestoreVersion = (versionNum: number) => {
    if (!editingRecord) return;
    const restored = restorePatternVersion(editingRecord.id, versionNum);
    if (restored) {
      setEditingRecord(restored);
      setAst(structuredClone(restored.ast));
      setSelectedBlockId(restored.ast.blocks[0]?.id ?? null);
      setHistoryOpen(false);
      setSaveMessage(`Restored v${versionNum} as v${restored.currentVersion}`);
      setTimeout(() => setSaveMessage(null), 2500);
    }
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-4 px-4 py-6 sm:px-6">
      <SecurityBanner compact />

      {/* Top Studio Metadata & Save Toolbar */}
      <section className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 shadow-xl shadow-slate-950/50">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-slate-400">Pattern Name</span>
              <input
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-slate-400">Purpose</span>
              <select
                value={purpose}
                onChange={(e) => setPurpose(e.target.value as PatternPurpose)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
              >
                <option value="personal">Personal</option>
                <option value="banking">Banking</option>
                <option value="work">Work</option>
                <option value="backup">Backup</option>
                <option value="custom">Custom</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-slate-400">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as PatternStatus)}
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
              >
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-slate-400">Version Note (Optional)</span>
              <input
                type="text"
                maxLength={100}
                value={changeNote}
                onChange={(e) => setChangeNote(e.target.value)}
                placeholder="e.g. Added Friday conditional"
                className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleNewPattern}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              New
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Templates
            </button>
            <button
              type="button"
              disabled={!editingRecord}
              onClick={() => setHistoryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-400 disabled:opacity-40"
            >
              <History className="h-3.5 w-3.5" />
              History {editingRecord ? `(v${editingRecord.currentVersion})` : ""}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-sky-500/20 hover:brightness-110"
            >
              <Save className="h-3.5 w-3.5" />
              Save Pattern
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe what this pattern is used for..."
            className="w-full max-w-2xl rounded-lg border border-slate-800/90 bg-slate-950/60 px-3 py-1.5 text-xs text-slate-300 focus:border-sky-400 focus:outline-none"
          />

          {saveMessage && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {saveMessage}
            </span>
          )}
        </div>
      </section>

      {/* Main 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="xl:col-span-3">
          <VariableLibraryPanel
            onAddVariable={handleAddVariable}
            onAddConstant={handleAddConstant}
            onAddConditional={handleAddConditional}
          />
        </div>

        <div className="space-y-4 xl:col-span-5">
          <PatternCanvas
            blocks={ast.blocks}
            joinSeparator={ast.joinSeparator}
            selectedBlockId={selectedBlockId}
            onSelectBlock={setSelectedBlockId}
            onChangeBlocks={(nextBlocks) => setAst((prev) => ({ ...prev, blocks: nextBlocks }))}
            onChangeSeparator={(sep) => setAst((prev) => ({ ...prev, joinSeparator: sep }))}
          />

          <DslEditorPanel
            ast={ast}
            onApplyAst={(nextAst) => {
              setAst(nextAst);
              setSelectedBlockId(nextAst.blocks[0]?.id ?? null);
            }}
          />
        </div>

        <div className="space-y-4 xl:col-span-4">
          <BlockInspector
            block={selectedBlock}
            onChangeBlock={(updated) =>
              setAst((prev) => ({
                ...prev,
                blocks: replaceBlockById(prev.blocks, updated),
              }))
            }
          />

          <SimulatorPanel
            ast={ast}
            context={simContext}
            onChangeContext={setSimContext}
            compact
          />
        </div>
      </div>

      <TemplatePickerModal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        onSelectTemplate={handleSelectTemplate}
      />

      <VersionHistoryDrawer
        open={historyOpen}
        patternName={name}
        currentVersion={editingRecord?.currentVersion ?? 1}
        versions={editingRecord?.versions ?? []}
        onClose={() => setHistoryOpen(false)}
        onRestoreVersion={handleRestoreVersion}
      />
    </div>
  );
}

export default function StudioPage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-6 py-12 text-sm text-slate-400">
            Loading Pattern Studio...
          </div>
        }
      >
        <PatternStudioWorkspace />
      </Suspense>
    </AppShell>
  );
}
