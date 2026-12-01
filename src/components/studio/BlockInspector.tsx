"use client";

import { ArrowDown, ArrowUp, Plus, SlidersHorizontal, Trash2, Wand2 } from "lucide-react";
import {
  describeTransformation,
  TRANSFORMATION_CATALOG,
  VARIABLE_MAP,
  type ConstantBlock,
  type PatternBlock,
  type TransformationSpec,
  type TransformationType,
  type VariableBlock,
} from "@/lib/pattern-engine";

interface BlockInspectorProps {
  block: PatternBlock | null;
  onChangeBlock: (updated: PatternBlock) => void;
}

function createDefaultTransform(type: TransformationType): TransformationSpec {
  switch (type) {
    case "reverse":
    case "uppercase":
    case "lowercase":
    case "first_char":
    case "last_char":
    case "abs":
    case "digit_sum":
    case "reverse_digits":
    case "remove_spaces":
      return { type };
    case "extract_chars":
      return { type, start: 0, length: 2 };
    case "concatenate":
      return { type, value: "-", position: "append" };
    case "add":
      return { type, operand: 1 };
    case "subtract":
      return { type, operand: 1 };
    case "multiply":
      return { type, operand: 2 };
    case "modulo":
      return { type, divisor: 10 };
    case "leading_zeros":
      return { type, width: 4 };
    case "pad":
      return { type, length: 4, char: "0", direction: "start" };
    case "separator":
      return { type, char: "-", interval: 2 };
    case "output_format":
      return { type, prefix: "", suffix: "" };
  }
}

export function BlockInspector({ block, onChangeBlock }: BlockInspectorProps) {
  if (!block) {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 text-xs text-slate-400 shadow-xl shadow-slate-950/50">
        <div className="flex items-center gap-2 text-slate-200 font-semibold mb-1">
          <SlidersHorizontal className="h-4 w-4 text-sky-400" />
          Block Configuration Inspector
        </div>
        <p className="leading-relaxed">
          Select any variable or constant block on the Pattern Canvas to customize its output format
          and add String, Math, or Formatting transformations.
        </p>
      </div>
    );
  }

  if (block.kind === "conditional") {
    return (
      <div className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 text-xs text-slate-300 shadow-xl shadow-slate-950/50">
        <div className="flex items-center gap-2 font-semibold text-indigo-200 mb-1">
          <SlidersHorizontal className="h-4 w-4 text-indigo-400" />
          Conditional Rule Block
        </div>
        <p className="text-slate-400 leading-relaxed">
          Configure IF / ELSE IF conditions and branch blocks directly inside the Conditional Card on the canvas.
          Select any variable inside a branch to edit its format and transformations here.
        </p>
      </div>
    );
  }

  const transforms = block.transformations;

  const updateTransforms = (nextTransforms: TransformationSpec[]) => {
    onChangeBlock({ ...block, transformations: nextTransforms });
  };

  const addTransform = (type: TransformationType) => {
    updateTransforms([...transforms, createDefaultTransform(type)]);
  };

  const moveTransform = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= transforms.length) return;
    const copy = [...transforms];
    const [item] = copy.splice(index, 1);
    if (!item) return;
    copy.splice(target, 0, item);
    updateTransforms(copy);
  };

  const removeTransform = (index: number) => {
    updateTransforms(transforms.filter((_, idx) => idx !== index));
  };

  const updateTransformAt = (index: number, nextSpec: TransformationSpec) => {
    const copy = [...transforms];
    copy[index] = nextSpec;
    updateTransforms(copy);
  };

  const renderVariableSettings = (vb: VariableBlock) => {
    const def = VARIABLE_MAP[vb.variableId];
    return (
      <div className="space-y-3">
        <div>
          <p className="text-xs font-semibold text-slate-100">{def.name}</p>
          <p className="text-[11px] text-slate-400">{def.description}</p>
        </div>

        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-slate-300">Output Format</span>
          <select
            value={vb.formatId}
            onChange={(e) => onChangeBlock({ ...vb, formatId: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
          >
            {def.formats.map((fmt) => (
              <option key={fmt.id} value={fmt.id}>
                {fmt.label} [{fmt.outputType}]
              </option>
            ))}
          </select>
        </label>

        {vb.variableId === "user_constant" && (
          <label className="flex flex-col gap-1 text-xs">
            <span className="font-medium text-slate-300">Block Constant Override</span>
            <input
              type="text"
              maxLength={32}
              value={vb.customConstant ?? ""}
              onChange={(e) => onChangeBlock({ ...vb, customConstant: e.target.value })}
              placeholder="Leave blank to use Simulator default"
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
            />
          </label>
        )}
      </div>
    );
  };

  const renderConstantSettings = (cb: ConstantBlock) => (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-slate-100">Static Constant Block</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-slate-300">Value</span>
          <input
            type="text"
            maxLength={32}
            value={cb.value}
            onChange={(e) => onChangeBlock({ ...cb, value: e.target.value })}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-emerald-200 focus:border-sky-400 focus:outline-none"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="font-medium text-slate-300">Data Type</span>
          <select
            value={cb.valueType}
            onChange={(e) =>
              onChangeBlock({ ...cb, valueType: e.target.value as "string" | "number" })
            }
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
          >
            <option value="string">String (preserves zeros)</option>
            <option value="number">Number (math-ready)</option>
          </select>
        </label>
      </div>
    </div>
  );

  const supportedSet =
    block.kind === "variable"
      ? new Set(VARIABLE_MAP[block.variableId].supportedTransformations)
      : null;

  return (
    <div className="space-y-4 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-4 shadow-xl shadow-slate-950/50">
      <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
        <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
          <SlidersHorizontal className="h-4 w-4 text-sky-400" />
          Block Inspector
        </span>
        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-400">
          {block.kind}
        </span>
      </div>

      {block.kind === "variable" ? renderVariableSettings(block) : renderConstantSettings(block)}

      {/* Transformations Pipeline */}
      <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Wand2 className="h-3.5 w-3.5 text-indigo-400" />
            Transformation Pipeline ({transforms.length})
          </span>
        </div>

        <div className="flex gap-2">
          <select
            defaultValue=""
            onChange={(e) => {
              const val = e.target.value as TransformationType | "";
              if (val) {
                addTransform(val);
                e.target.value = "";
              }
            }}
            className="w-full rounded-xl border border-indigo-500/35 bg-slate-950 px-3 py-2 text-xs text-slate-200 focus:border-indigo-400 focus:outline-none"
          >
            <option value="">+ Add transformation...</option>
            {(["string", "math", "formatting"] as const).map((cat) => (
              <optgroup
                key={cat}
                label={
                  cat === "string"
                    ? "String Operations"
                    : cat === "math"
                    ? "Mathematical Operations"
                    : "Formatting Operations"
                }
              >
                {TRANSFORMATION_CATALOG.filter(
                  (t) => t.category === cat && (!supportedSet || supportedSet.has(t.type))
                ).map((t) => (
                  <option key={t.type} value={t.type}>
                    {t.label} — {t.description}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        {transforms.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-800 px-3 py-2.5 text-[11px] text-slate-500">
            No transformations applied. Raw formatted value passes directly to output.
          </p>
        ) : (
          <div className="space-y-2">
            {transforms.map((spec, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-slate-950/80 p-2.5 text-xs space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-indigo-300">
                    {idx + 1}. {describeTransformation(spec)}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveTransform(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveTransform(idx, 1)}
                      disabled={idx === transforms.length - 1}
                      className="rounded p-1 text-slate-400 hover:bg-slate-800 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeTransform(idx)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-950/60 hover:text-rose-300"
                      title="Remove transformation"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Parameter Editors */}
                {spec.type === "extract_chars" && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-400">
                      Start Index
                      <input
                        type="number"
                        min={0}
                        value={spec.start}
                        onChange={(e) =>
                          updateTransformAt(idx, {
                            ...spec,
                            start: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400">
                      Length
                      <input
                        type="number"
                        min={1}
                        max={64}
                        value={spec.length}
                        onChange={(e) =>
                          updateTransformAt(idx, {
                            ...spec,
                            length: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                  </div>
                )}

                {spec.type === "concatenate" && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-400">
                      Text
                      <input
                        type="text"
                        maxLength={32}
                        value={spec.value}
                        onChange={(e) =>
                          updateTransformAt(idx, { ...spec, value: e.target.value })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400">
                      Position
                      <select
                        value={spec.position}
                        onChange={(e) =>
                          updateTransformAt(idx, {
                            ...spec,
                            position: e.target.value as "append" | "prepend",
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                      >
                        <option value="append">Append</option>
                        <option value="prepend">Prepend</option>
                      </select>
                    </label>
                  </div>
                )}

                {(spec.type === "add" || spec.type === "subtract" || spec.type === "multiply") && (
                  <label className="block text-[11px] text-slate-400">
                    Operand
                    <input
                      type="number"
                      value={spec.operand}
                      onChange={(e) =>
                        updateTransformAt(idx, {
                          ...spec,
                          operand: Number(e.target.value) || 0,
                        })
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                    />
                  </label>
                )}

                {spec.type === "modulo" && (
                  <label className="block text-[11px] text-slate-400">
                    Divisor (non-zero)
                    <input
                      type="number"
                      value={spec.divisor}
                      onChange={(e) =>
                        updateTransformAt(idx, {
                          ...spec,
                          divisor: Number(e.target.value) || 0,
                        })
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                    />
                  </label>
                )}

                {spec.type === "leading_zeros" && (
                  <label className="block text-[11px] text-slate-400">
                    Target Width
                    <input
                      type="number"
                      min={1}
                      max={32}
                      value={spec.width}
                      onChange={(e) =>
                        updateTransformAt(idx, {
                          ...spec,
                          width: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                    />
                  </label>
                )}

                {spec.type === "pad" && (
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-[11px] text-slate-400">
                      Length
                      <input
                        type="number"
                        min={1}
                        max={32}
                        value={spec.length}
                        onChange={(e) =>
                          updateTransformAt(idx, {
                            ...spec,
                            length: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400">
                      Char
                      <input
                        type="text"
                        maxLength={1}
                        value={spec.char}
                        onChange={(e) =>
                          updateTransformAt(idx, { ...spec, char: e.target.value || "0" })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400">
                      Side
                      <select
                        value={spec.direction}
                        onChange={(e) =>
                          updateTransformAt(idx, {
                            ...spec,
                            direction: e.target.value as "start" | "end",
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-slate-100"
                      >
                        <option value="start">Start</option>
                        <option value="end">End</option>
                      </select>
                    </label>
                  </div>
                )}

                {spec.type === "separator" && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-400">
                      Separator
                      <input
                        type="text"
                        maxLength={4}
                        value={spec.char}
                        onChange={(e) =>
                          updateTransformAt(idx, { ...spec, char: e.target.value })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400">
                      Every N Chars
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={spec.interval}
                        onChange={(e) =>
                          updateTransformAt(idx, {
                            ...spec,
                            interval: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                  </div>
                )}

                {spec.type === "output_format" && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[11px] text-slate-400">
                      Prefix
                      <input
                        type="text"
                        maxLength={16}
                        value={spec.prefix}
                        onChange={(e) =>
                          updateTransformAt(idx, { ...spec, prefix: e.target.value })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                    <label className="text-[11px] text-slate-400">
                      Suffix
                      <input
                        type="text"
                        maxLength={16}
                        value={spec.suffix}
                        onChange={(e) =>
                          updateTransformAt(idx, { ...spec, suffix: e.target.value })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-slate-100"
                      />
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Transform Shortcuts */}
      <div className="flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-3">
        {(["reverse", "first_char", "uppercase", "digit_sum", "leading_zeros"] as const).map(
          (quickType) => {
            if (supportedSet && !supportedSet.has(quickType)) return null;
            return (
              <button
                key={quickType}
                type="button"
                onClick={() => addTransform(quickType)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-300 hover:border-sky-400 hover:text-sky-200"
              >
                <Plus className="h-2.5 w-2.5" />
                {quickType.replace("_", " ")}
              </button>
            );
          }
        )}
      </div>
    </div>
  );
}
