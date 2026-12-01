"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  VARIABLE_LIBRARY,
  type ComparisonOperator,
  type ConditionExpr,
  type ConditionOperand,
  type VariableId,
} from "@/lib/pattern-engine";

interface ConditionEditorProps {
  expr: ConditionExpr;
  onChange: (next: ConditionExpr) => void;
  depth?: number;
}

const OPERATORS: Array<{ value: ComparisonOperator; label: string; unary?: boolean }> = [
  { value: "equals", label: "= Equals" },
  { value: "not_equals", label: "!= Not Equals" },
  { value: "greater_than", label: "> Greater Than" },
  { value: "less_than", label: "< Less Than" },
  { value: "greater_or_equal", label: ">= Greater or Equal" },
  { value: "less_or_equal", label: "<= Less or Equal" },
  { value: "contains", label: "CONTAINS" },
  { value: "is_even", label: "IS EVEN", unary: true },
  { value: "is_odd", label: "IS ODD", unary: true },
];

function OperandEditor({
  operand,
  onChange,
}: {
  operand: ConditionOperand;
  onChange: (next: ConditionOperand) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        value={operand.kind}
        onChange={(e) => {
          if (e.target.value === "variable") {
            onChange({ kind: "variable", variableId: "day_of_week" });
          } else {
            onChange({ kind: "literal", value: "Friday" });
          }
        }}
        className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 focus:border-sky-400 focus:outline-none"
      >
        <option value="variable">Variable</option>
        <option value="literal">Value</option>
      </select>

      {operand.kind === "variable" ? (
        <select
          value={operand.variableId}
          onChange={(e) =>
            onChange({ kind: "variable", variableId: e.target.value as VariableId })
          }
          className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-sky-200 focus:border-sky-400 focus:outline-none"
        >
          {VARIABLE_LIBRARY.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.id})
            </option>
          ))}
        </select>
      ) : (
        <input
          type="text"
          value={operand.value}
          onChange={(e) => onChange({ kind: "literal", value: e.target.value })}
          placeholder="Literal..."
          className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-[11px] text-emerald-200 focus:border-sky-400 focus:outline-none"
        />
      )}
    </div>
  );
}

export function ConditionEditor({ expr, onChange, depth = 0 }: ConditionEditorProps) {
  const wrapWithNot = () => {
    if (expr.kind === "not") {
      onChange(expr.expr);
    } else {
      onChange({ kind: "not", expr });
    }
  };

  const combineWith = (operator: "AND" | "OR") => {
    onChange({
      kind: "logical",
      operator,
      left: expr,
      right: {
        kind: "comparison",
        left: { kind: "variable", variableId: "hour" },
        operator: "greater_or_equal",
        right: { kind: "literal", value: "12" },
      },
    });
  };

  return (
    <div
      className={`space-y-2 rounded-xl border p-2.5 ${
        depth > 0
          ? "border-indigo-500/25 bg-slate-950/70"
          : "border-slate-800 bg-slate-900/60"
      }`}
    >
      {expr.kind === "not" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="rounded bg-amber-500/20 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
              NOT (Negated)
            </span>
            <button
              type="button"
              onClick={wrapWithNot}
              className="text-[11px] text-slate-400 hover:text-rose-300"
            >
              Remove NOT
            </button>
          </div>
          <ConditionEditor
            expr={expr.expr}
            onChange={(inner) => onChange({ kind: "not", expr: inner })}
            depth={depth + 1}
          />
        </div>
      )}

      {expr.kind === "logical" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <select
              value={expr.operator}
              onChange={(e) =>
                onChange({ ...expr, operator: e.target.value as "AND" | "OR" })
              }
              className="rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-indigo-200 focus:outline-none"
            >
              <option value="AND">AND (Both True)</option>
              <option value="OR">OR (Either True)</option>
            </select>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={wrapWithNot}
                className="rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:border-amber-400"
              >
                Toggle NOT
              </button>
              <button
                type="button"
                onClick={() => onChange(expr.left)}
                title="Remove right condition"
                className="rounded border border-slate-700 p-1 text-slate-400 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>

          <ConditionEditor
            expr={expr.left}
            onChange={(left) => onChange({ ...expr, left })}
            depth={depth + 1}
          />
          <ConditionEditor
            expr={expr.right}
            onChange={(right) => onChange({ ...expr, right })}
            depth={depth + 1}
          />
        </div>
      )}

      {expr.kind === "comparison" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <OperandEditor
              operand={expr.left}
              onChange={(left) => onChange({ ...expr, left })}
            />

            <select
              value={expr.operator}
              onChange={(e) => {
                const op = e.target.value as ComparisonOperator;
                const isUnary = op === "is_even" || op === "is_odd";
                onChange({
                  ...expr,
                  operator: op,
                  right: isUnary ? undefined : (expr.right ?? { kind: "literal", value: "" }),
                });
              }}
              className="rounded-lg border border-sky-500/35 bg-sky-500/10 px-2 py-1 font-mono text-[11px] font-semibold text-sky-200 focus:outline-none"
            >
              {OPERATORS.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>

            {expr.operator !== "is_even" && expr.operator !== "is_odd" && (
              <OperandEditor
                operand={expr.right ?? { kind: "literal", value: "" }}
                onChange={(right) => onChange({ ...expr, right })}
              />
            )}
          </div>

          {depth < 4 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => combineWith("AND")}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-indigo-400"
              >
                <Plus className="h-2.5 w-2.5" /> AND
              </button>
              <button
                type="button"
                onClick={() => combineWith("OR")}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-indigo-400"
              >
                <Plus className="h-2.5 w-2.5" /> OR
              </button>
              <button
                type="button"
                onClick={wrapWithNot}
                className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-amber-400"
              >
                NOT
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
