import { evaluateCondition, formatConditionExpr } from "./conditions";
import { applyTransformation, describeTransformation } from "./transformations";
import type {
  BlockEvaluationTrace,
  ConditionEvaluationTrace,
  EvaluationResult,
  PatternAst,
  PatternBlock,
  PatternError,
  SimulationContext,
  TransformationSpec,
  TransformationStepTrace,
  TypedValue,
  ValueType,
  VariableId,
  VariableSnapshot,
} from "./types";
import {
  extractVariableValue,
  type ParsedDateTimeParts,
  parseSimulationDateTime,
  VARIABLE_MAP,
} from "./variables";

export const MAX_AST_DEPTH = 5;
export const MAX_EVALUATED_NODES = 100;

interface EvalState {
  parts: ParsedDateTimeParts;
  ctx: SimulationContext;
  nodeCount: number;
  segmentOutputs: Array<{ blockId: string; label: string; value: TypedValue }>;
  variableSnapshots: Partial<Record<VariableId, VariableSnapshot>>;
  blockTraces: BlockEvaluationTrace[];
  conditionTraces: ConditionEvaluationTrace[];
  errors: PatternError[];
}

function runTransformations(
  blockId: string,
  label: string,
  initialValue: TypedValue,
  transformations: TransformationSpec[],
  state: EvalState
): TypedValue {
  let current = initialValue;
  const steps: TransformationStepTrace[] = [];

  for (const spec of transformations) {
    const res = applyTransformation(current, spec);
    if (!res.ok) {
      state.errors.push({
        code: res.code ?? "INVALID_MATH_OPERAND",
        message: res.message,
        blockId,
      });
      break;
    }
    steps.push({
      type: spec.type,
      label: describeTransformation(spec),
      input: current,
      output: res.value,
    });
    current = res.value;
  }

  state.blockTraces.push({
    blockId,
    kind: label.startsWith("Const") ? "constant" : "variable",
    label,
    initialValue,
    steps,
    finalValue: current,
  });

  return current;
}

function evaluateBlocks(blocks: PatternBlock[], state: EvalState, depth: number): void {
  if (depth > MAX_AST_DEPTH) {
    state.errors.push({
      code: "MAX_DEPTH_EXCEEDED",
      message: `Pattern nesting exceeded safe maximum depth (${MAX_AST_DEPTH}).`,
    });
    return;
  }

  for (const block of blocks) {
    state.nodeCount += 1;
    if (state.nodeCount > MAX_EVALUATED_NODES) {
      state.errors.push({
        code: "MAX_NODES_EXCEEDED",
        message: `Pattern evaluation exceeded safe maximum node budget (${MAX_EVALUATED_NODES}).`,
      });
      return;
    }

    if (block.kind === "variable") {
      const def = VARIABLE_MAP[block.variableId];
      if (!def) {
        state.errors.push({
          code: "UNKNOWN_VARIABLE",
          message: `Unknown variable "${block.variableId}".`,
          blockId: block.id,
        });
        continue;
      }

      const extracted = extractVariableValue(
        block.variableId,
        block.formatId,
        state.parts,
        state.ctx,
        block.customConstant
      );

      if (!extracted.ok) {
        state.errors.push({
          code: block.variableId === "device_context" ? "PRIVACY_DISABLED" : "INVALID_CONSTANT",
          message: extracted.message,
          blockId: block.id,
        });
        continue;
      }

      state.variableSnapshots[block.variableId] = {
        variableId: block.variableId,
        name: def.name,
        formatId: extracted.resolvedFormatId,
        value: extracted.value,
      };

      const finalVal = runTransformations(
        block.id,
        def.name,
        extracted.value,
        block.transformations,
        state
      );

      state.segmentOutputs.push({
        blockId: block.id,
        label: def.name,
        value: finalVal,
      });
    } else if (block.kind === "constant") {
      const trimmed = block.value.trim();
      const isValidNum = /^-?\d+(\.\d+)?$/.test(trimmed);
      if (block.valueType === "number" && !isValidNum) {
        state.errors.push({
          code: "INVALID_CONSTANT",
          message: `Constant "${block.value}" is marked as number but is not numeric.`,
          blockId: block.id,
        });
        continue;
      }
      const initialValue: TypedValue = {
        raw: block.value,
        numericValue: isValidNum ? Number(trimmed) : null,
        type: block.valueType,
      };
      const finalVal = runTransformations(
        block.id,
        `Constant ("${block.value}")`,
        initialValue,
        block.transformations,
        state
      );
      state.segmentOutputs.push({
        blockId: block.id,
        label: `Constant ("${block.value}")`,
        value: finalVal,
      });
    } else if (block.kind === "conditional") {
      let matchedBranch = false;
      for (let i = 0; i < block.branches.length; i++) {
        const branch = block.branches[i];
        if (!branch) continue;
        const label = i === 0 ? "IF" : `ELSE IF #${i}`;
        const exprText = formatConditionExpr(branch.condition);
        const condRes = evaluateCondition(branch.condition, state.parts, state.ctx);

        if (!condRes.ok) {
          state.errors.push({
            code: "INVALID_MATH_OPERAND",
            message: condRes.message,
            blockId: block.id,
          });
          state.conditionTraces.push({
            blockId: block.id,
            branchIndex: i,
            branchLabel: label,
            expressionText: exprText,
            matched: false,
            details: condRes.message,
          });
          break;
        }

        const willTake = !matchedBranch && condRes.matched;
        state.conditionTraces.push({
          blockId: block.id,
          branchIndex: i,
          branchLabel: label,
          expressionText: exprText,
          matched: willTake,
          details: condRes.details,
        });

        if (willTake) {
          matchedBranch = true;
          evaluateBlocks(branch.blocks, state, depth + 1);
        }
      }

      if (!matchedBranch && block.elseBlocks.length > 0) {
        state.conditionTraces.push({
          blockId: block.id,
          branchIndex: null,
          branchLabel: "ELSE",
          expressionText: "Fallback ELSE branch",
          matched: true,
          details: "Previous branches evaluated to false; executing ELSE branch.",
        });
        evaluateBlocks(block.elseBlocks, state, depth + 1);
      } else if (!matchedBranch && block.elseBlocks.length === 0) {
        state.conditionTraces.push({
          blockId: block.id,
          branchIndex: null,
          branchLabel: "ELSE",
          expressionText: "No ELSE branch configured",
          matched: false,
          details: "No branch matched and no ELSE fallback blocks exist.",
        });
      }
    }
  }
}

export function evaluatePattern(ast: PatternAst, ctx: SimulationContext): EvaluationResult {
  const started = performance.now();
  const parsed = parseSimulationDateTime(ctx);

  if (!parsed.ok) {
    const code = parsed.error.includes("time zone") ? "INVALID_TIMEZONE" : "INVALID_DATE";
    return {
      ok: false,
      output: "",
      outputType: "string",
      segmentOutputs: [],
      variableSnapshots: {},
      blockTraces: [],
      conditionTraces: [],
      errors: [{ code, message: parsed.error }],
      durationMs: Math.max(0, performance.now() - started),
    };
  }

  const state: EvalState = {
    parts: parsed.parts,
    ctx,
    nodeCount: 0,
    segmentOutputs: [],
    variableSnapshots: {},
    blockTraces: [],
    conditionTraces: [],
    errors: [],
  };

  evaluateBlocks(ast.blocks, state, 0);

  const separator = ast.joinSeparator ?? "";
  const joined = state.segmentOutputs.map((seg) => seg.value.raw).join(separator);

  let outputType: ValueType = "string";
  if (
    state.segmentOutputs.length === 1 &&
    separator === "" &&
    state.segmentOutputs[0]?.value.type === "number"
  ) {
    outputType = "number";
  }

  return {
    ok: state.errors.length === 0,
    output: state.errors.length === 0 ? joined : "",
    outputType,
    segmentOutputs: state.segmentOutputs,
    variableSnapshots: state.variableSnapshots,
    blockTraces: state.blockTraces,
    conditionTraces: state.conditionTraces,
    errors: state.errors,
    durationMs: Number((performance.now() - started).toFixed(3)),
  };
}
