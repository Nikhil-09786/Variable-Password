import type {
  ComparisonOperator,
  ConditionExpr,
  ConditionOperand,
  SimulationContext,
  TypedValue,
} from "./types";
import { extractVariableValue, type ParsedDateTimeParts, VARIABLE_MAP } from "./variables";

const MAX_CONDITION_DEPTH = 6;

export function formatConditionExpr(expr: ConditionExpr): string {
  switch (expr.kind) {
    case "not":
      return `NOT (${formatConditionExpr(expr.expr)})`;
    case "logical":
      return `(${formatConditionExpr(expr.left)} ${expr.operator} ${formatConditionExpr(expr.right)})`;
    case "comparison": {
      const leftText = formatOperand(expr.left);
      if (expr.operator === "is_even") return `${leftText} IS EVEN`;
      if (expr.operator === "is_odd") return `${leftText} IS ODD`;
      const opSymbol = operatorToSymbol(expr.operator);
      const rightText = expr.right ? formatOperand(expr.right) : '""';
      return `${leftText} ${opSymbol} ${rightText}`;
    }
  }
}

function formatOperand(op: ConditionOperand): string {
  if (op.kind === "variable") {
    const name = op.variableId.toUpperCase();
    const isDefault = !op.formatId || op.formatId === VARIABLE_MAP[op.variableId]?.defaultFormat;
    return isDefault ? name : `${name}@${op.formatId}`;
  }
  return JSON.stringify(op.value);
}

function operatorToSymbol(op: ComparisonOperator): string {
  switch (op) {
    case "equals":
      return "=";
    case "not_equals":
      return "!=";
    case "greater_than":
      return ">";
    case "less_than":
      return "<";
    case "greater_or_equal":
      return ">=";
    case "less_or_equal":
      return "<=";
    case "is_even":
      return "IS EVEN";
    case "is_odd":
      return "IS ODD";
    case "contains":
      return "CONTAINS";
  }
}

function resolveOperand(
  operand: ConditionOperand,
  parts: ParsedDateTimeParts,
  ctx: SimulationContext
): { ok: true; value: TypedValue } | { ok: false; message: string } {
  if (operand.kind === "literal") {
    const trimmed = operand.value.trim();
    const isNum = /^-?\d+(\.\d+)?$/.test(trimmed);
    return {
      ok: true,
      value: {
        raw: operand.value,
        numericValue: isNum ? Number(trimmed) : null,
        type: isNum ? "number" : "string",
      },
    };
  }
  const def = VARIABLE_MAP[operand.variableId];
  if (!def) {
    return { ok: false, message: `Unknown variable in condition: ${operand.variableId}` };
  }
  const res = extractVariableValue(
    operand.variableId,
    operand.formatId ?? def.defaultFormat,
    parts,
    ctx
  );
  if (!res.ok) return res;
  return { ok: true, value: res.value };
}

function toComparableNumber(val: TypedValue): number | null {
  if (val.numericValue !== null && Number.isFinite(val.numericValue)) {
    return val.numericValue;
  }
  if (/^-?\d+(\.\d+)?$/.test(val.raw.trim())) {
    return Number(val.raw.trim());
  }
  return null;
}

export function evaluateCondition(
  expr: ConditionExpr,
  parts: ParsedDateTimeParts,
  ctx: SimulationContext,
  depth = 0
): { ok: true; matched: boolean; details: string } | { ok: false; message: string } {
  if (depth > MAX_CONDITION_DEPTH) {
    return { ok: false, message: `Condition nesting exceeded maximum depth (${MAX_CONDITION_DEPTH}).` };
  }

  switch (expr.kind) {
    case "not": {
      const inner = evaluateCondition(expr.expr, parts, ctx, depth + 1);
      if (!inner.ok) return inner;
      return {
        ok: true,
        matched: !inner.matched,
        details: `NOT (${inner.details}) => ${!inner.matched}`,
      };
    }
    case "logical": {
      const left = evaluateCondition(expr.left, parts, ctx, depth + 1);
      if (!left.ok) return left;
      const right = evaluateCondition(expr.right, parts, ctx, depth + 1);
      if (!right.ok) return right;
      const matched = expr.operator === "AND" ? left.matched && right.matched : left.matched || right.matched;
      return {
        ok: true,
        matched,
        details: `(${left.details}) ${expr.operator} (${right.details}) => ${matched}`,
      };
    }
    case "comparison": {
      const leftRes = resolveOperand(expr.left, parts, ctx);
      if (!leftRes.ok) return leftRes;
      const lv = leftRes.value;

      if (expr.operator === "is_even" || expr.operator === "is_odd") {
        const num = toComparableNumber(lv);
        if (num === null || !Number.isInteger(num)) {
          return {
            ok: false,
            message: `Operator ${expr.operator.toUpperCase()} requires an integer, got "${lv.raw}".`,
          };
        }
        const isEven = Math.abs(num) % 2 === 0;
        const matched = expr.operator === "is_even" ? isEven : !isEven;
        return {
          ok: true,
          matched,
          details: `"${lv.raw}" ${expr.operator === "is_even" ? "IS EVEN" : "IS ODD"} => ${matched}`,
        };
      }

      if (!expr.right) {
        return { ok: false, message: `Comparison operator ${expr.operator} requires a right-hand value.` };
      }
      const rightRes = resolveOperand(expr.right, parts, ctx);
      if (!rightRes.ok) return rightRes;
      const rv = rightRes.value;

      let matched = false;
      switch (expr.operator) {
        case "equals": {
          const ln = toComparableNumber(lv);
          const rn = toComparableNumber(rv);
          if (lv.type === "number" && rv.type === "number" && ln !== null && rn !== null) {
            matched = ln === rn;
          } else {
            matched = lv.raw.trim().toLowerCase() === rv.raw.trim().toLowerCase();
          }
          break;
        }
        case "not_equals": {
          const ln = toComparableNumber(lv);
          const rn = toComparableNumber(rv);
          if (lv.type === "number" && rv.type === "number" && ln !== null && rn !== null) {
            matched = ln !== rn;
          } else {
            matched = lv.raw.trim().toLowerCase() !== rv.raw.trim().toLowerCase();
          }
          break;
        }
        case "contains": {
          matched = lv.raw.toLowerCase().includes(rv.raw.toLowerCase());
          break;
        }
        case "greater_than":
        case "less_than":
        case "greater_or_equal":
        case "less_or_equal": {
          const ln = toComparableNumber(lv);
          const rn = toComparableNumber(rv);
          if (ln === null || rn === null) {
            return {
              ok: false,
              message: `Numeric comparison "${operatorToSymbol(expr.operator)}" requires numbers, got "${lv.raw}" and "${rv.raw}".`,
            };
          }
          if (expr.operator === "greater_than") matched = ln > rn;
          if (expr.operator === "less_than") matched = ln < rn;
          if (expr.operator === "greater_or_equal") matched = ln >= rn;
          if (expr.operator === "less_or_equal") matched = ln <= rn;
          break;
        }
      }

      return {
        ok: true,
        matched,
        details: `"${lv.raw}" ${operatorToSymbol(expr.operator)} "${rv.raw}" => ${matched}`,
      };
    }
  }
}
