import { formatConditionExpr } from "./conditions";
import type {
  ComparisonOperator,
  ConditionExpr,
  ConditionOperand,
  ConditionalBlock,
  ConditionalBranch,
  ConstantBlock,
  PatternAst,
  PatternBlock,
  TransformationSpec,
  VariableBlock,
  VariableId,
} from "./types";
import { VARIABLE_MAP } from "./variables";

/**
 * Restricted Expression Language (DSL)
 *
 * Intentionally non-Turing-complete: no loops, no arbitrary JS/Python,
 * no host environment access, strictly bounded AST depth.
 *
 * Example:
 *   IF DAY_OF_WEEK = "Friday" THEN
 *     CURRENT_TIME + DATE + MONTH
 *   ELSE
 *     MONTH + CURRENT_TIME + DATE
 *   END
 */

const VARIABLE_ALIASES: Record<string, VariableId> = {
  TIME: "current_time",
  CURRENT_TIME: "current_time",
  HOUR: "hour",
  MINUTE: "minute",
  SECOND: "second",
  SECONDS: "second",
  AM_PM: "am_pm",
  TIME_12H: "time_12h",
  TIME_24H: "time_24h",
  DATE: "date",
  MONTH: "month",
  YEAR: "year",
  SHORT_YEAR: "short_year",
  DAY: "day_of_week",
  DAY_OF_WEEK: "day_of_week",
  DAY_NUMBER: "day_number",
  DAY_OF_YEAR: "day_of_year",
  WEEK_NUMBER: "week_number",
  TIMEZONE: "timezone_offset",
  TIMEZONE_OFFSET: "timezone_offset",
  DEVICE_LOCAL_DATETIME: "device_local_datetime",
  SESSION_COUNTER: "session_counter",
  USER_CONSTANT: "user_constant",
  DEVICE_CONTEXT: "device_context",
};

function makeId(prefix: string, counter: { n: number }): string {
  counter.n += 1;
  return `${prefix}_${counter.n}`;
}

function serializeTransformChain(base: string, transforms: TransformationSpec[]): string {
  let out = base;
  for (const t of transforms) {
    switch (t.type) {
      case "reverse":
        out = `REVERSE(${out})`;
        break;
      case "uppercase":
        out = `UPPERCASE(${out})`;
        break;
      case "lowercase":
        out = `LOWERCASE(${out})`;
        break;
      case "first_char":
        out = `FIRST_CHAR(${out})`;
        break;
      case "last_char":
        out = `LAST_CHAR(${out})`;
        break;
      case "extract_chars":
        out = `EXTRACT(${out}, ${t.start}, ${t.length})`;
        break;
      case "concatenate":
        out =
          t.position === "prepend"
            ? `PREPEND(${out}, ${JSON.stringify(t.value)})`
            : `APPEND(${out}, ${JSON.stringify(t.value)})`;
        break;
      case "add":
        out = `ADD(${out}, ${t.operand})`;
        break;
      case "subtract":
        out = `SUBTRACT(${out}, ${t.operand})`;
        break;
      case "multiply":
        out = `MULTIPLY(${out}, ${t.operand})`;
        break;
      case "modulo":
        out = `MODULO(${out}, ${t.divisor})`;
        break;
      case "abs":
        out = `ABS(${out})`;
        break;
      case "digit_sum":
        out = `DIGIT_SUM(${out})`;
        break;
      case "reverse_digits":
        out = `REVERSE_DIGITS(${out})`;
        break;
      case "leading_zeros":
        out = `LEADING_ZEROS(${out}, ${t.width})`;
        break;
      case "remove_spaces":
        out = `REMOVE_SPACES(${out})`;
        break;
      case "pad":
        out = `PAD(${out}, ${t.length}, ${JSON.stringify(t.char)}, ${JSON.stringify(t.direction)})`;
        break;
      case "separator":
        out = `SEPARATOR(${out}, ${JSON.stringify(t.char)}, ${t.interval})`;
        break;
      case "output_format":
        out = `WRAP(${out}, ${JSON.stringify(t.prefix)}, ${JSON.stringify(t.suffix)})`;
        break;
    }
  }
  return out;
}

function serializeBlock(block: PatternBlock, indent: string): string {
  if (block.kind === "variable") {
    const def = VARIABLE_MAP[block.variableId];
    const base =
      block.formatId && block.formatId !== def.defaultFormat
        ? `${block.variableId.toUpperCase()}@${block.formatId}`
        : block.variableId.toUpperCase();
    return serializeTransformChain(base, block.transformations);
  }
  if (block.kind === "constant") {
    return serializeTransformChain(JSON.stringify(block.value), block.transformations);
  }

  const lines: string[] = [];
  block.branches.forEach((branch, idx) => {
    const keyword = idx === 0 ? "IF" : "ELSE IF";
    lines.push(`${indent}${keyword} ${formatConditionExpr(branch.condition)} THEN`);
    lines.push(`${indent}  ${serializeBlocks(branch.blocks, `${indent}  `)}`);
  });
  if (block.elseBlocks.length > 0) {
    lines.push(`${indent}ELSE`);
    lines.push(`${indent}  ${serializeBlocks(block.elseBlocks, `${indent}  `)}`);
  }
  lines.push(`${indent}END`);
  return lines.join("\n");
}

function serializeBlocks(blocks: PatternBlock[], indent = ""): string {
  if (blocks.length === 0) return '""';
  const hasConditional = blocks.some((b) => b.kind === "conditional");
  if (!hasConditional) {
    return blocks.map((b) => serializeBlock(b, indent)).join(" + ");
  }
  return blocks.map((b) => serializeBlock(b, indent)).join(`\n${indent}+ `);
}

export function serializeAstToDsl(ast: PatternAst): string {
  return serializeBlocks(ast.blocks, "");
}

// ======================= RESTRICTED TOKENIZER & PARSER =======================

type Token =
  | { kind: "ident"; value: string; pos: number }
  | { kind: "string"; value: string; pos: number }
  | { kind: "number"; value: number; pos: number }
  | { kind: "symbol"; value: string; pos: number }
  | { kind: "eof"; pos: number };

function tokenize(input: string): { ok: true; tokens: Token[] } | { ok: false; error: string } {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i] ?? "";
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    // Comments starting with # or //
    if (ch === "#" || (ch === "/" && input[i + 1] === "/")) {
      while (i < input.length && input[i] !== "\n") i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i += 1;
      let buf = "";
      let closed = false;
      while (i < input.length) {
        const c = input[i] ?? "";
        if (c === "\\" && i + 1 < input.length) {
          buf += input[i + 1] ?? "";
          i += 2;
          continue;
        }
        if (c === quote) {
          closed = true;
          i += 1;
          break;
        }
        buf += c;
        i += 1;
      }
      if (!closed) {
        return { ok: false, error: `Unterminated string literal at position ${start}.` };
      }
      tokens.push({ kind: "string", value: buf, pos: start });
      continue;
    }

    const twoChar = input.slice(i, i + 2);
    if (twoChar === "!=" || twoChar === ">=" || twoChar === "<=" || twoChar === "==") {
      tokens.push({ kind: "symbol", value: twoChar, pos: i });
      i += 2;
      continue;
    }

    if (ch === "@") {
      tokens.push({ kind: "symbol", value: "@", pos: i });
      i += 1;
      // Read format identifier (may start with digits like 12h_compact or 24h_colon)
      const fmtStart = i;
      let fmtIdent = "";
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i] ?? "")) {
        fmtIdent += input[i] ?? "";
        i += 1;
      }
      if (fmtIdent) {
        tokens.push({ kind: "ident", value: fmtIdent, pos: fmtStart });
      }
      continue;
    }

    if (/[0-9]/.test(ch) || (ch === "-" && /[0-9]/.test(input[i + 1] ?? ""))) {
      const start = i;
      let numStr = ch;
      i += 1;
      while (i < input.length && /[0-9.]/.test(input[i] ?? "")) {
        numStr += input[i] ?? "";
        i += 1;
      }
      const num = Number(numStr);
      if (!Number.isFinite(num)) {
        return { ok: false, error: `Invalid number "${numStr}" at position ${start}.` };
      }
      tokens.push({ kind: "number", value: num, pos: start });
      continue;
    }

    if ("+-(),=><".includes(ch)) {
      tokens.push({ kind: "symbol", value: ch, pos: i });
      i += 1;
      continue;
    }

    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      let ident = "";
      while (i < input.length && /[A-Za-z0-9_]/.test(input[i] ?? "")) {
        ident += input[i] ?? "";
        i += 1;
      }
      tokens.push({ kind: "ident", value: ident, pos: start });
      continue;
    }

    return { ok: false, error: `Unexpected character "${ch}" at position ${i}.` };
  }

  tokens.push({ kind: "eof", pos: input.length });
  return { ok: true, tokens };
}

class DslParser {
  private pos = 0;
  private idCounter = { n: 0 };

  constructor(private readonly tokens: Token[]) {}

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] ?? { kind: "eof", pos: 0 };
  }

  private consume(): Token {
    const t = this.peek();
    this.pos += 1;
    return t;
  }

  private matchKeyword(kw: string): boolean {
    const t = this.peek();
    if (t.kind === "ident" && t.value.toUpperCase() === kw) {
      this.pos += 1;
      return true;
    }
    return false;
  }

  private isKeyword(kw: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t.kind === "ident" && t.value.toUpperCase() === kw;
  }

  private matchSymbol(sym: string): boolean {
    const t = this.peek();
    if (t.kind === "symbol" && t.value === sym) {
      this.pos += 1;
      return true;
    }
    return false;
  }

  private expectSymbol(sym: string): void {
    if (!this.matchSymbol(sym)) {
      const t = this.peek();
      throw new Error(`Expected "${sym}" near position ${t.pos}.`);
    }
  }

  parseProgram(): PatternBlock[] {
    const blocks = this.parseSequence(0);
    if (this.peek().kind !== "eof") {
      throw new Error(`Unexpected token near position ${this.peek().pos}.`);
    }
    return blocks;
  }

  private parseSequence(depth: number): PatternBlock[] {
    if (depth > 5) {
      throw new Error("Maximum conditional nesting depth (5) exceeded in DSL.");
    }
    const blocks: PatternBlock[] = [];
    blocks.push(this.parseTerm(depth));
    while (this.matchSymbol("+")) {
      blocks.push(this.parseTerm(depth));
    }
    return blocks;
  }

  private parseTerm(depth: number): PatternBlock {
    if (this.matchKeyword("IF")) {
      return this.parseConditional(depth);
    }
    return this.parseValueExpr();
  }

  private parseConditional(depth: number): ConditionalBlock {
    const branches: ConditionalBranch[] = [];
    const firstCond = this.parseOrCondition();
    if (!this.matchKeyword("THEN") && !this.matchSymbol(":")) {
      throw new Error(`Expected THEN after IF condition near position ${this.peek().pos}.`);
    }
    const firstBlocks = this.parseSequence(depth + 1);
    branches.push({
      id: makeId("branch", this.idCounter),
      condition: firstCond,
      blocks: firstBlocks,
    });

    while (this.isKeyword("ELSE") && this.isKeyword("IF", 1)) {
      this.consume(); // ELSE
      this.consume(); // IF
      const cond = this.parseOrCondition();
      if (!this.matchKeyword("THEN") && !this.matchSymbol(":")) {
        throw new Error(`Expected THEN after ELSE IF condition near position ${this.peek().pos}.`);
      }
      const b = this.parseSequence(depth + 1);
      branches.push({
        id: makeId("branch", this.idCounter),
        condition: cond,
        blocks: b,
      });
    }

    let elseBlocks: PatternBlock[] = [];
    if (this.matchKeyword("ELSE")) {
      elseBlocks = this.parseSequence(depth + 1);
    }

    if (!this.matchKeyword("END")) {
      throw new Error(`Expected END to close IF block near position ${this.peek().pos}.`);
    }

    return {
      id: makeId("cond", this.idCounter),
      kind: "conditional",
      branches,
      elseBlocks,
    };
  }

  private parseOrCondition(): ConditionExpr {
    let left = this.parseAndCondition();
    while (this.matchKeyword("OR")) {
      const right = this.parseAndCondition();
      left = { kind: "logical", operator: "OR", left, right };
    }
    return left;
  }

  private parseAndCondition(): ConditionExpr {
    let left = this.parseNotCondition();
    while (this.matchKeyword("AND")) {
      const right = this.parseNotCondition();
      left = { kind: "logical", operator: "AND", left, right };
    }
    return left;
  }

  private parseNotCondition(): ConditionExpr {
    if (this.matchKeyword("NOT")) {
      return { kind: "not", expr: this.parseNotCondition() };
    }
    if (this.matchSymbol("(")) {
      const inner = this.parseOrCondition();
      this.expectSymbol(")");
      return inner;
    }
    return this.parseComparison();
  }

  private parseOperand(): ConditionOperand {
    const t = this.peek();
    if (t.kind === "string") {
      this.consume();
      return { kind: "literal", value: t.value };
    }
    if (t.kind === "number") {
      this.consume();
      return { kind: "literal", value: String(t.value) };
    }
    if (t.kind === "ident") {
      this.consume();
      const upper = t.value.toUpperCase();
      const mapped = VARIABLE_ALIASES[upper];
      if (!mapped) {
        return { kind: "literal", value: t.value };
      }
      let formatId: string | undefined;
      if (this.matchSymbol("@")) {
        const fmtTok = this.consume();
        if (fmtTok.kind !== "ident") {
          throw new Error(`Expected format identifier after "@" at position ${fmtTok.pos}.`);
        }
        if (!VARIABLE_MAP[mapped].formats.some((f) => f.id === fmtTok.value)) {
          throw new Error(`Format "${fmtTok.value}" is not valid for variable ${mapped}.`);
        }
        formatId = fmtTok.value;
      }
      return { kind: "variable", variableId: mapped, formatId };
    }
    throw new Error(`Expected condition operand near position ${t.pos}.`);
  }

  private parseComparison(): ConditionExpr {
    const left = this.parseOperand();
    if (this.matchKeyword("IS")) {
      if (this.matchKeyword("EVEN")) {
        return { kind: "comparison", left, operator: "is_even" };
      }
      if (this.matchKeyword("ODD")) {
        return { kind: "comparison", left, operator: "is_odd" };
      }
      throw new Error(`Expected EVEN or ODD after IS near position ${this.peek().pos}.`);
    }

    let operator: ComparisonOperator;
    const t = this.peek();
    if (t.kind === "symbol" && (t.value === "=" || t.value === "==")) {
      this.consume();
      operator = "equals";
    } else if (t.kind === "symbol" && t.value === "!=") {
      this.consume();
      operator = "not_equals";
    } else if (t.kind === "symbol" && t.value === ">") {
      this.consume();
      operator = "greater_than";
    } else if (t.kind === "symbol" && t.value === "<") {
      this.consume();
      operator = "less_than";
    } else if (t.kind === "symbol" && t.value === ">=") {
      this.consume();
      operator = "greater_or_equal";
    } else if (t.kind === "symbol" && t.value === "<=") {
      this.consume();
      operator = "less_or_equal";
    } else if (this.matchKeyword("CONTAINS")) {
      operator = "contains";
    } else {
      throw new Error(`Expected comparison operator (=, !=, >, <, >=, <=, IS EVEN, CONTAINS) near position ${t.pos}.`);
    }

    const right = this.parseOperand();
    return { kind: "comparison", left, operator, right };
  }

  private parseValueExpr(): VariableBlock | ConstantBlock {
    const t = this.peek();
    if (t.kind === "string") {
      this.consume();
      return {
        id: makeId("const", this.idCounter),
        kind: "constant",
        value: t.value,
        valueType: "string",
        transformations: [],
      };
    }
    if (t.kind === "number") {
      this.consume();
      return {
        id: makeId("const", this.idCounter),
        kind: "constant",
        value: String(t.value),
        valueType: "number",
        transformations: [],
      };
    }
    if (t.kind !== "ident") {
      throw new Error(`Expected variable or function call near position ${t.pos}.`);
    }

    this.consume();
    const upper = t.value.toUpperCase();

    // Check if function call: FUNC(inner, args...)
    if (this.matchSymbol("(")) {
      const inner = this.parseValueExpr();
      const args: Array<string | number> = [];
      while (this.matchSymbol(",")) {
        const argTok = this.consume();
        if (argTok.kind === "string" || argTok.kind === "number" || argTok.kind === "ident") {
          args.push(argTok.value);
        } else {
          throw new Error(`Invalid function argument near position ${argTok.pos}.`);
        }
      }
      this.expectSymbol(")");
      const spec = buildTransformFromDsl(upper, args);
      inner.transformations.push(spec);
      return inner;
    }

    // Variable reference
    const variableId = VARIABLE_ALIASES[upper];
    if (!variableId) {
      throw new Error(`Unknown variable or function "${t.value}".`);
    }
    const def = VARIABLE_MAP[variableId];
    let formatId = def.defaultFormat;
    if (this.matchSymbol("@")) {
      const fmtTok = this.consume();
      if (fmtTok.kind !== "ident") {
        throw new Error(`Expected format name after "@" at position ${fmtTok.pos}.`);
      }
      if (!def.formats.some((f) => f.id === fmtTok.value)) {
        throw new Error(`Format "${fmtTok.value}" is not valid for variable ${variableId}.`);
      }
      formatId = fmtTok.value;
    }

    return {
      id: makeId("var", this.idCounter),
      kind: "variable",
      variableId,
      formatId,
      transformations: [],
    };
  }
}

function buildTransformFromDsl(fnName: string, args: Array<string | number>): TransformationSpec {
  switch (fnName) {
    case "REVERSE":
      return { type: "reverse" };
    case "UPPERCASE":
      return { type: "uppercase" };
    case "LOWERCASE":
      return { type: "lowercase" };
    case "FIRST_CHAR":
    case "FIRST_LETTER":
      return { type: "first_char" };
    case "LAST_CHAR":
      return { type: "last_char" };
    case "EXTRACT":
      return { type: "extract_chars", start: Number(args[0] ?? 0), length: Number(args[1] ?? 2) };
    case "PREPEND":
      return { type: "concatenate", value: String(args[0] ?? ""), position: "prepend" };
    case "APPEND":
    case "CONCATENATE":
      return { type: "concatenate", value: String(args[0] ?? ""), position: "append" };
    case "ADD":
      return { type: "add", operand: Number(args[0] ?? 0) };
    case "SUBTRACT":
      return { type: "subtract", operand: Number(args[0] ?? 0) };
    case "MULTIPLY":
      return { type: "multiply", operand: Number(args[0] ?? 1) };
    case "MODULO":
      return { type: "modulo", divisor: Number(args[0] ?? 10) };
    case "ABS":
      return { type: "abs" };
    case "DIGIT_SUM":
      return { type: "digit_sum" };
    case "REVERSE_DIGITS":
      return { type: "reverse_digits" };
    case "LEADING_ZEROS":
      return { type: "leading_zeros", width: Number(args[0] ?? 2) };
    case "REMOVE_SPACES":
      return { type: "remove_spaces" };
    case "PAD":
      return {
        type: "pad",
        length: Number(args[0] ?? 4),
        char: String(args[1] ?? "0"),
        direction: args[2] === "end" ? "end" : "start",
      };
    case "SEPARATOR":
      return {
        type: "separator",
        char: String(args[0] ?? "-"),
        interval: Number(args[1] ?? 2),
      };
    case "WRAP":
      return {
        type: "output_format",
        prefix: String(args[0] ?? ""),
        suffix: String(args[1] ?? ""),
      };
    default:
      throw new Error(`Unsupported transformation function "${fnName}" in restricted DSL.`);
  }
}

export function parseExpressionDsl(
  dsl: string,
  joinSeparator = ""
): { ok: true; ast: PatternAst } | { ok: false; error: string } {
  const trimmed = dsl.trim();
  if (!trimmed) {
    return { ok: false, error: "Expression cannot be empty." };
  }
  const tokenized = tokenize(trimmed);
  if (!tokenized.ok) {
    return { ok: false, error: tokenized.error };
  }
  try {
    const parser = new DslParser(tokenized.tokens);
    const blocks = parser.parseProgram();
    return { ok: true, ast: { blocks, joinSeparator } };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Failed to parse pattern DSL.",
    };
  }
}
