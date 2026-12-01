"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GitBranch,
  GripVertical,
  Plus,
  Trash2,
  Type,
  Variable,
} from "lucide-react";
import {
  describeTransformation,
  VARIABLE_LIBRARY,
  VARIABLE_MAP,
  type ConditionalBlock,
  type PatternBlock,
  type VariableId,
} from "@/lib/pattern-engine";
import { ConditionEditor } from "./ConditionEditor";

export function makeBlockId(prefix = "blk"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createVariableBlock(variableId: VariableId): PatternBlock {
  const def = VARIABLE_MAP[variableId];
  return {
    id: makeBlockId("var"),
    kind: "variable",
    variableId,
    formatId: def.defaultFormat,
    transformations: [],
  };
}

export function createConstantBlock(value = "-", valueType: "string" | "number" = "string"): PatternBlock {
  return {
    id: makeBlockId("const"),
    kind: "constant",
    value,
    valueType,
    transformations: [],
  };
}

export function createConditionalBlock(): ConditionalBlock {
  return {
    id: makeBlockId("cond"),
    kind: "conditional",
    branches: [
      {
        id: makeBlockId("br"),
        condition: {
          kind: "comparison",
          left: { kind: "variable", variableId: "day_of_week", formatId: "full" },
          operator: "equals",
          right: { kind: "literal", value: "Friday" },
        },
        blocks: [createVariableBlock("current_time"), createVariableBlock("date")],
      },
    ],
    elseBlocks: [createVariableBlock("month"), createVariableBlock("current_time")],
  };
}

interface SequenceListProps {
  blocks: PatternBlock[];
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
  onChangeBlocks: (next: PatternBlock[]) => void;
  depth?: number;
}

function SequenceList({
  blocks,
  selectedBlockId,
  onSelectBlock,
  onChangeBlocks,
  depth = 0,
}: SequenceListProps) {
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [quickAddVar, setQuickAddVar] = useState<VariableId>("current_time");

  const moveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(target, 0, item);
    onChangeBlocks(copy);
  };

  const duplicateAt = (index: number) => {
    const item = blocks[index];
    if (!item) return;
    const clone: PatternBlock = structuredClone(item);
    clone.id = makeBlockId(clone.kind === "conditional" ? "cond" : "blk");
    const copy = [...blocks];
    copy.splice(index + 1, 0, clone);
    onChangeBlocks(copy);
    onSelectBlock(clone.id);
  };

  const removeAt = (index: number) => {
    onChangeBlocks(blocks.filter((_, idx) => idx !== index));
  };

  const updateAt = (index: number, nextBlock: PatternBlock) => {
    const copy = [...blocks];
    copy[index] = nextBlock;
    onChangeBlocks(copy);
  };

  const handleDropOnSlot = (e: React.DragEvent, targetIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverIdx(null);

    const draggedVar = e.dataTransfer.getData("application/x-uvas-variable") as VariableId | "";
    if (draggedVar && VARIABLE_MAP[draggedVar]) {
      const nextBlock = createVariableBlock(draggedVar);
      const copy = [...blocks];
      copy.splice(targetIndex, 0, nextBlock);
      onChangeBlocks(copy);
      onSelectBlock(nextBlock.id);
      return;
    }

    const blockIdxRaw = e.dataTransfer.getData(`application/x-uvas-block-d${depth}`);
    if (blockIdxRaw !== "") {
      const fromIdx = Number(blockIdxRaw);
      if (Number.isInteger(fromIdx) && fromIdx >= 0 && fromIdx < blocks.length) {
        const copy = [...blocks];
        const [moved] = copy.splice(fromIdx, 1);
        if (!moved) return;
        const adjustedTarget = fromIdx < targetIndex ? targetIndex - 1 : targetIndex;
        copy.splice(adjustedTarget, 0, moved);
        onChangeBlocks(copy);
      }
    }
  };

  return (
    <div
      className="space-y-2.5"
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        if (e.target === e.currentTarget) {
          handleDropOnSlot(e, blocks.length);
        }
      }}
    >
      {blocks.length === 0 && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOverIdx(0);
          }}
          onDragLeave={() => setDragOverIdx(null)}
          onDrop={(e) => handleDropOnSlot(e, 0)}
          className={`rounded-xl border-2 border-dashed p-6 text-center text-xs transition ${
            dragOverIdx === 0
              ? "border-sky-400 bg-sky-500/10 text-sky-200"
              : "border-slate-800 bg-slate-950/40 text-slate-500"
          }`}
        >
          Drag variables here from the library, or use the quick-add controls below.
        </div>
      )}

      {blocks.map((block, index) => {
        const isSelected = block.id === selectedBlockId;

        return (
          <div
            key={block.id}
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              e.dataTransfer.setData(`application/x-uvas-block-d${depth}`, String(index));
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setDragOverIdx(index);
            }}
            onDragLeave={() => setDragOverIdx(null)}
            onDrop={(e) => handleDropOnSlot(e, index)}
            onClick={(e) => {
              e.stopPropagation();
              onSelectBlock(block.id);
            }}
            className={`rounded-2xl border p-3 transition ${
              dragOverIdx === index
                ? "border-sky-400 ring-2 ring-sky-400/25"
                : isSelected
                ? "border-sky-400/75 bg-[#101c38] shadow-lg shadow-sky-950/40"
                : "border-slate-800/90 bg-slate-950/75 hover:border-slate-700"
            }`}
          >
            {/* Block Header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="cursor-grab text-slate-500 hover:text-slate-300" title="Drag to reorder">
                  <GripVertical className="h-4 w-4" />
                </span>

                {block.kind === "variable" && (
                  <>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/15 text-sky-300">
                      <Variable className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-100">
                          {VARIABLE_MAP[block.variableId].name}
                        </span>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-sky-300">
                          @{block.formatId}
                        </span>
                      </div>
                      {block.transformations.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {block.transformations.map((tr, tIdx) => (
                            <span
                              key={tIdx}
                              className="rounded-md border border-indigo-500/35 bg-indigo-500/15 px-1.5 py-0.5 font-mono text-[10px] text-indigo-200"
                            >
                              {describeTransformation(tr)}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {block.kind === "constant" && (
                  <>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-300">
                      <Type className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-semibold text-slate-100">
                          Static Constant
                        </span>
                        <code className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-emerald-300">
                          &quot;{block.value}&quot;
                        </code>
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          {block.valueType}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {block.kind === "conditional" && (
                  <>
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
                      <GitBranch className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-xs font-semibold text-indigo-200">
                      Conditional Logic Rule (IF / ELSE IF / ELSE)
                    </span>
                  </>
                )}
              </div>

              {/* Block Action Controls */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveBlock(index, -1);
                  }}
                  disabled={index === 0}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-25"
                  title="Move up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    moveBlock(index, 1);
                  }}
                  disabled={index === blocks.length - 1}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-25"
                  title="Move down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    duplicateAt(index);
                  }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-sky-200"
                  title="Duplicate block"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    removeAt(index);
                  }}
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-950/70 hover:text-rose-300"
                  title="Remove block"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Conditional Branches Nested Editor */}
            {block.kind === "conditional" && (
              <div className="mt-3 space-y-3 border-l-2 border-indigo-500/40 pl-3">
                {block.branches.map((branch, bIdx) => (
                  <div
                    key={branch.id}
                    className="space-y-2 rounded-xl border border-indigo-500/25 bg-[#090e1c] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-200">
                        {bIdx === 0 ? "IF" : `ELSE IF #${bIdx}`}
                      </span>
                      {block.branches.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateAt(index, {
                              ...block,
                              branches: block.branches.filter((_, bi) => bi !== bIdx),
                            });
                          }}
                          className="text-[11px] text-slate-400 hover:text-rose-300"
                        >
                          Remove branch
                        </button>
                      )}
                    </div>

                    <ConditionEditor
                      expr={branch.condition}
                      onChange={(nextCond) => {
                        const nextBranches = [...block.branches];
                        nextBranches[bIdx] = { ...branch, condition: nextCond };
                        updateAt(index, { ...block, branches: nextBranches });
                      }}
                    />

                    <div className="pt-1">
                      <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                        Then evaluate sequence:
                      </p>
                      <SequenceList
                        blocks={branch.blocks}
                        selectedBlockId={selectedBlockId}
                        onSelectBlock={onSelectBlock}
                        onChangeBlocks={(nextSubBlocks) => {
                          const nextBranches = [...block.branches];
                          nextBranches[bIdx] = { ...branch, blocks: nextSubBlocks };
                          updateAt(index, { ...block, branches: nextBranches });
                        }}
                        depth={depth + 1}
                      />
                    </div>
                  </div>
                ))}

                {/* Add ELSE IF */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updateAt(index, {
                      ...block,
                      branches: [
                        ...block.branches,
                        {
                          id: makeBlockId("br"),
                          condition: {
                            kind: "comparison",
                            left: { kind: "variable", variableId: "hour" },
                            operator: "greater_or_equal",
                            right: { kind: "literal", value: "12" },
                          },
                          blocks: [createVariableBlock("time_24h")],
                        },
                      ],
                    });
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/20"
                >
                  <Plus className="h-3 w-3" /> Add ELSE IF Branch
                </button>

                {/* ELSE Fallback */}
                <div className="space-y-2 rounded-xl border border-slate-800 bg-[#080c17] p-3">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300">
                      ELSE (Fallback)
                    </span>
                  </div>
                  <SequenceList
                    blocks={block.elseBlocks}
                    selectedBlockId={selectedBlockId}
                    onSelectBlock={onSelectBlock}
                    onChangeBlocks={(nextElse) =>
                      updateAt(index, { ...block, elseBlocks: nextElse })
                    }
                    depth={depth + 1}
                  />
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Quick Inline Add Bar (especially handy inside nested branches) */}
      {depth > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <select
            value={quickAddVar}
            onChange={(e) => setQuickAddVar(e.target.value as VariableId)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
          >
            {VARIABLE_LIBRARY.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const nb = createVariableBlock(quickAddVar);
              onChangeBlocks([...blocks, nb]);
              onSelectBlock(nb.id);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/35 bg-sky-500/15 px-2 py-1 text-[11px] text-sky-200 hover:bg-sky-500/25"
          >
            <Plus className="h-3 w-3" /> Variable
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const nc = createConstantBlock("-");
              onChangeBlocks([...blocks, nc]);
              onSelectBlock(nc.id);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:border-sky-400"
          >
            <Plus className="h-3 w-3" /> Constant
          </button>
          {depth < 4 && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const ncond = createConditionalBlock();
                onChangeBlocks([...blocks, ncond]);
                onSelectBlock(ncond.id);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2 py-1 text-[11px] text-indigo-200 hover:bg-indigo-500/20"
            >
              <Plus className="h-3 w-3" /> Nested IF
            </button>
          )}
        </div>
      )}
    </div>
  );
}

interface PatternCanvasProps {
  blocks: PatternBlock[];
  joinSeparator: string;
  selectedBlockId: string | null;
  onSelectBlock: (id: string) => void;
  onChangeBlocks: (next: PatternBlock[]) => void;
  onChangeSeparator: (sep: string) => void;
}

export function PatternCanvas({
  blocks,
  joinSeparator,
  selectedBlockId,
  onSelectBlock,
  onChangeBlocks,
  onChangeSeparator,
}: PatternCanvasProps) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 shadow-xl shadow-slate-950/50">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Visual Pattern Canvas
          </h2>
          <p className="text-xs text-slate-400">
            Drag blocks to reorder, click any block to configure formats &amp; transformations.
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300">
          <span>Join Separator:</span>
          <select
            value={joinSeparator}
            onChange={(e) => onChangeSeparator(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
          >
            <option value="">None (Concatenate)</option>
            <option value="-">Hyphen (-)</option>
            <option value=":">Colon (:)</option>
            <option value="_">Underscore (_)</option>
            <option value=".">Dot (.)</option>
          </select>
        </label>
      </div>

      <SequenceList
        blocks={blocks}
        selectedBlockId={selectedBlockId}
        onSelectBlock={onSelectBlock}
        onChangeBlocks={onChangeBlocks}
        depth={0}
      />
    </div>
  );
}
