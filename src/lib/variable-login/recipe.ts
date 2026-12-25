import {
  evaluatePattern,
  isValidTimezone,
  parseExpressionDsl,
  type ConditionExpr,
  type PatternAst,
  type PatternBlock,
  type VariableId,
} from "@/lib/pattern-engine";
import { contextAt } from "./clock";

/**
 * A login recipe is a pattern with exactly one USER_CONSTANT in it.
 *
 *   FIRST_CHAR(DAY) + USER_CONSTANT + REVERSE(TIME)
 *   '-- variable --'  '- constant -'  '- variable -'
 *
 * At any minute the variable parts render to a known prefix and suffix, which we
 * call a "frame". Removing the frame from what the user typed leaves the
 * constant, so the server only ever needs a slow hash of that constant.
 */
export interface LoginRecipe {
  dsl: string;
  joinSeparator: string;
  timezone: string;
}

export interface Frame {
  prefix: string;
  suffix: string;
}

export const MINUTE_MS = 60_000;
export const MAX_DSL_LENGTH = 2_000;
/** NIST SP 800-63B-4: at least 15 characters when a password can be the only factor. */
export const MIN_SECRET_LENGTH = 15;
export const MAX_SECRET_LENGTH = 64;
/** Accept the previous, current and next minute: slow typing and small clock drift. */
export const ACCEPTED_MINUTE_OFFSETS = [0, -1, 1] as const;

export type CompiledRecipe = LoginRecipe & { ast: PatternAst; secretBlockId: string };
export type CompileResult = { ok: true; recipe: CompiledRecipe } | { ok: false; error: string };

const NOT_REPRODUCIBLE: Partial<Record<VariableId, string>> = {
  second: "SECOND changes faster than anyone can type it.",
  session_counter: "SESSION_COUNTER is only available in the simulator.",
  device_context: "DEVICE_CONTEXT is only available in the simulator.",
};
const FORMATS_WITH_SECONDS = new Set(["hhmmss_padded", "hh_mm_ss_colon"]);

interface VariableUse {
  id: VariableId;
  formatId?: string;
  where: "top" | "branch" | "condition";
}

function usesInCondition(expr: ConditionExpr): VariableUse[] {
  if (expr.kind === "not") return usesInCondition(expr.expr);
  if (expr.kind === "logical") return [...usesInCondition(expr.left), ...usesInCondition(expr.right)];
  return [expr.left, expr.right].flatMap((operand) =>
    operand?.kind === "variable"
      ? [{ id: operand.variableId, formatId: operand.formatId, where: "condition" as const }]
      : []
  );
}

function variableUses(blocks: PatternBlock[], where: "top" | "branch"): VariableUse[] {
  return blocks.flatMap((block): VariableUse[] => {
    if (block.kind === "constant") return [];
    if (block.kind === "variable") return [{ id: block.variableId, formatId: block.formatId, where }];
    return [
      ...block.branches.flatMap((branch) => [
        ...usesInCondition(branch.condition),
        ...variableUses(branch.blocks, "branch"),
      ]),
      ...variableUses(block.elseBlocks, "branch"),
    ];
  });
}

/** Full check for a new recipe, including that it keeps changing all year round. */
export function compileRecipe(input: LoginRecipe): CompileResult {
  const compiled = compileSavedRecipe(input);
  return compiled.ok ? checkRotation(compiled.recipe) : compiled;
}

/** Fast path for sign-in: the recipe already passed compileRecipe when it was saved. */
export function compileSavedRecipe(input: LoginRecipe): CompileResult {
  const fail = (error: string): CompileResult => ({ ok: false, error });

  if (input.dsl.length > MAX_DSL_LENGTH) return fail(`Pattern is longer than ${MAX_DSL_LENGTH} characters.`);
  if (input.joinSeparator.length > 4) return fail("Separator can be at most 4 characters.");
  if (!isValidTimezone(input.timezone)) return fail(`Unknown time zone "${input.timezone}".`);

  const parsed = parseExpressionDsl(input.dsl, input.joinSeparator);
  if (!parsed.ok) return fail(parsed.error);

  const uses = variableUses(parsed.ast.blocks, "top");
  for (const use of uses) {
    const reason = NOT_REPRODUCIBLE[use.id];
    if (reason) return fail(reason);
    if (use.formatId && FORMATS_WITH_SECONDS.has(use.formatId)) return fail(NOT_REPRODUCIBLE.second!);
  }

  const secretUses = uses.filter((use) => use.id === "user_constant");
  if (secretUses.length !== 1) {
    return fail("A login pattern needs USER_CONSTANT exactly once. That is your secret part.");
  }
  const secretBlock = parsed.ast.blocks.find(
    (block) => block.kind === "variable" && block.variableId === "user_constant"
  );
  if (!secretBlock || secretBlock.kind !== "variable") {
    return fail("USER_CONSTANT must be outside IF blocks, so your secret is always required.");
  }
  if (secretBlock.transformations.length > 0 || secretBlock.formatId !== "text") {
    return fail("USER_CONSTANT must be used as it is, without transformations.");
  }

  return { ok: true, recipe: { ...input, ast: parsed.ast, secretBlockId: secretBlock.id } };
}

/** Renders the variable parts for one instant. Null when the pattern fails at that time. */
export function renderFrame(recipe: CompiledRecipe, instant: Date): Frame | null {
  const result = evaluatePattern(recipe.ast, contextAt(instant, recipe.timezone));
  if (!result.ok) return null;
  const at = result.segmentOutputs.findIndex((segment) => segment.blockId === recipe.secretBlockId);
  if (at === -1) return null;
  const sep = recipe.joinSeparator;
  const raw = result.segmentOutputs.map((segment) => segment.value.raw);
  return {
    prefix: raw.slice(0, at).map((value) => value + sep).join(""),
    suffix: raw.slice(at + 1).map((value) => sep + value).join(""),
  };
}

export function composeCode(frame: Frame, secret: string): string {
  return frame.prefix + secret + frame.suffix;
}

/** Removes the frame from a typed code. Null when the code does not fit the frame. */
export function extractSecret(frame: Frame, code: string): string | null {
  const length = code.length - frame.prefix.length - frame.suffix.length;
  if (length < MIN_SECRET_LENGTH || length > MAX_SECRET_LENGTH) return null;
  if (!code.startsWith(frame.prefix) || !code.endsWith(frame.suffix)) return null;
  return code.slice(frame.prefix.length, frame.prefix.length + length);
}

/** The frames that are valid right now, newest first, without duplicates. */
export function acceptedFrames(recipe: CompiledRecipe, now: Date): Frame[] {
  const seen = new Set<string>();
  const frames: Frame[] = [];
  for (const offset of ACCEPTED_MINUTE_OFFSETS) {
    const frame = renderFrame(recipe, new Date(now.getTime() + offset * MINUTE_MS));
    if (!frame) continue;
    const key = JSON.stringify([frame.prefix, frame.suffix]);
    if (!seen.has(key)) {
      seen.add(key);
      frames.push(frame);
    }
  }
  return frames;
}

export function checkSecret(secret: string): string | null {
  if (!/^[\x21-\x7E]*$/.test(secret)) return "Use only letters, numbers and symbols, without spaces.";
  if (secret.length < MIN_SECRET_LENGTH) return `Use at least ${MIN_SECRET_LENGTH} characters.`;
  if (secret.length > MAX_SECRET_LENGTH) return `Use at most ${MAX_SECRET_LENGTH} characters.`;
  if (new Set(secret).size < 5) return "Use at least 5 different characters.";
  return null;
}

/** Instants spread over a year (weekdays, month ends, all hours) for checking a recipe. */
function sampleInstants(): Date[] {
  const start = Date.UTC(2027, 0, 1);
  const samples: Date[] = [];
  for (let i = 0; i < 180; i++) {
    samples.push(new Date(start + i * 2 * 86_400_000 + ((i * 487) % 1440) * MINUTE_MS));
  }
  return samples;
}

/** True when a code seen today works again tomorrow at the same time (no date in the pattern). */
export function repeatsDaily(recipe: CompiledRecipe): boolean {
  const samples = sampleInstants();
  const repeats = samples.filter((instant) => {
    const today = renderFrame(recipe, instant);
    const tomorrow = renderFrame(recipe, new Date(instant.getTime() + 1440 * MINUTE_MS));
    return today?.prefix === tomorrow?.prefix && today?.suffix === tomorrow?.suffix;
  });
  return repeats.length > samples.length / 2;
}

function checkRotation(recipe: CompiledRecipe): CompileResult {
  let changed = 0;
  const samples = sampleInstants();
  for (const instant of samples) {
    const now = renderFrame(recipe, instant);
    const next = renderFrame(recipe, new Date(instant.getTime() + MINUTE_MS));
    if (!now || !next) return { ok: false, error: "This pattern fails at some dates or times, which would lock you out." };
    if (now.prefix.length + now.suffix.length > 64) return { ok: false, error: "The variable part is too long to type." };
    if (now.prefix !== next.prefix || now.suffix !== next.suffix) changed += 1;
  }
  if (changed / samples.length < 0.95) {
    return {
      ok: false,
      error: "The variable part must change every minute, so a stolen code expires. Add TIME or MINUTE, in every IF branch.",
    };
  }
  return { ok: true, recipe };
}
