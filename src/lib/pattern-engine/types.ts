export type VariableCategory = "time" | "date" | "advanced";

export type ValueType = "string" | "number";

export type VariableId =
  | "current_time"
  | "hour"
  | "minute"
  | "second"
  | "am_pm"
  | "time_12h"
  | "time_24h"
  | "date"
  | "month"
  | "year"
  | "short_year"
  | "day_of_week"
  | "day_number"
  | "day_of_year"
  | "week_number"
  | "timezone_offset"
  | "device_local_datetime"
  | "session_counter"
  | "user_constant"
  | "device_context";

export type TransformationType =
  | "reverse"
  | "uppercase"
  | "lowercase"
  | "first_char"
  | "last_char"
  | "extract_chars"
  | "concatenate"
  | "add"
  | "subtract"
  | "multiply"
  | "modulo"
  | "abs"
  | "digit_sum"
  | "reverse_digits"
  | "leading_zeros"
  | "remove_spaces"
  | "pad"
  | "separator"
  | "output_format";

export type TransformationCategory = "string" | "math" | "formatting";

export type TransformationSpec =
  | { type: "reverse" }
  | { type: "uppercase" }
  | { type: "lowercase" }
  | { type: "first_char" }
  | { type: "last_char" }
  | { type: "extract_chars"; start: number; length: number }
  | { type: "concatenate"; value: string; position: "append" | "prepend" }
  | { type: "add"; operand: number }
  | { type: "subtract"; operand: number }
  | { type: "multiply"; operand: number }
  | { type: "modulo"; divisor: number }
  | { type: "abs" }
  | { type: "digit_sum" }
  | { type: "reverse_digits" }
  | { type: "leading_zeros"; width: number }
  | { type: "remove_spaces" }
  | { type: "pad"; length: number; char: string; direction: "start" | "end" }
  | { type: "separator"; char: string; interval: number }
  | { type: "output_format"; prefix: string; suffix: string };

export interface FormatOption {
  id: string;
  label: string;
  example: string;
  outputType: ValueType;
  description: string;
}

export interface VariableDefinition {
  id: VariableId;
  name: string;
  category: VariableCategory;
  description: string;
  dataType: ValueType;
  defaultFormat: string;
  formats: FormatOption[];
  supportedTransformations: TransformationType[];
  exampleOutput: string;
  validationRules: string[];
  privacyNote?: string;
}

export interface TypedValue {
  raw: string;
  numericValue: number | null;
  type: ValueType;
}

export interface VariableBlock {
  id: string;
  kind: "variable";
  variableId: VariableId;
  formatId: string;
  customConstant?: string;
  transformations: TransformationSpec[];
}

export interface ConstantBlock {
  id: string;
  kind: "constant";
  value: string;
  valueType: ValueType;
  transformations: TransformationSpec[];
}

export type ComparisonOperator =
  | "equals"
  | "not_equals"
  | "greater_than"
  | "less_than"
  | "greater_or_equal"
  | "less_or_equal"
  | "is_even"
  | "is_odd"
  | "contains";

export type ConditionOperand =
  | { kind: "variable"; variableId: VariableId; formatId?: string }
  | { kind: "literal"; value: string };

export type ConditionExpr =
  | {
      kind: "comparison";
      left: ConditionOperand;
      operator: ComparisonOperator;
      right?: ConditionOperand;
    }
  | {
      kind: "logical";
      operator: "AND" | "OR";
      left: ConditionExpr;
      right: ConditionExpr;
    }
  | {
      kind: "not";
      expr: ConditionExpr;
    };

export interface ConditionalBranch {
  id: string;
  condition: ConditionExpr;
  blocks: PatternBlock[];
}

export interface ConditionalBlock {
  id: string;
  kind: "conditional";
  branches: ConditionalBranch[];
  elseBlocks: PatternBlock[];
}

export type PatternBlock = VariableBlock | ConstantBlock | ConditionalBlock;

export interface PatternAst {
  blocks: PatternBlock[];
  joinSeparator: string;
}

export interface SimulationContext {
  /** Local wall-clock components in the selected timezone OR ISO string */
  date: string; // YYYY-MM-DD
  time: string; // HH:mm:ss
  timezone: string; // IANA timezone e.g. 'Asia/Kolkata', 'UTC'
  sessionCounter: number;
  userConstant: string;
  deviceContext: string;
  allowDeviceContext: boolean;
}

export interface VariableSnapshot {
  variableId: VariableId;
  name: string;
  formatId: string;
  value: TypedValue;
}

export interface TransformationStepTrace {
  type: TransformationType;
  label: string;
  input: TypedValue;
  output: TypedValue;
}

export interface ConditionEvaluationTrace {
  blockId: string;
  branchIndex: number | null; // null means ELSE branch
  branchLabel: string;
  expressionText: string;
  matched: boolean;
  details: string;
}

export interface BlockEvaluationTrace {
  blockId: string;
  kind: PatternBlock["kind"];
  label: string;
  initialValue: TypedValue;
  steps: TransformationStepTrace[];
  finalValue: TypedValue;
}

export interface PatternError {
  code:
    | "INVALID_DATE"
    | "INVALID_TIMEZONE"
    | "INVALID_MATH_OPERAND"
    | "DIVISION_BY_ZERO"
    | "MAX_DEPTH_EXCEEDED"
    | "MAX_NODES_EXCEEDED"
    | "INVALID_CONSTANT"
    | "PRIVACY_DISABLED"
    | "DSL_SYNTAX_ERROR"
    | "UNKNOWN_VARIABLE";
  message: string;
  blockId?: string;
}

export interface EvaluationResult {
  ok: boolean;
  output: string;
  outputType: ValueType;
  segmentOutputs: Array<{ blockId: string; label: string; value: TypedValue }>;
  variableSnapshots: Partial<Record<VariableId, VariableSnapshot>>;
  blockTraces: BlockEvaluationTrace[];
  conditionTraces: ConditionEvaluationTrace[];
  errors: PatternError[];
  durationMs: number;
}

export type PatternPurpose = "personal" | "banking" | "work" | "backup" | "custom";
export type PatternStatus = "draft" | "active" | "archived";

export interface PatternVersion {
  version: number;
  ast: PatternAst;
  dsl: string;
  changeNote: string;
  createdAt: string;
}

export interface PatternRecord {
  id: string;
  name: string;
  description: string;
  purpose: PatternPurpose;
  status: PatternStatus;
  currentVersion: number;
  ast: PatternAst;
  versions: PatternVersion[];
  createdAt: string;
  updatedAt: string;
}
