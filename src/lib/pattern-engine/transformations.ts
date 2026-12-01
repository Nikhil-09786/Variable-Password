import type {
  TransformationCategory,
  TransformationSpec,
  TransformationType,
  TypedValue,
} from "./types";

export interface TransformationMeta {
  type: TransformationType;
  label: string;
  category: TransformationCategory;
  description: string;
  requiresNumeric: boolean;
}

export const TRANSFORMATION_CATALOG: TransformationMeta[] = [
  // String operations
  { type: "reverse", label: "Reverse", category: "string", description: "Reverse characters (preserves leading zeros)", requiresNumeric: false },
  { type: "uppercase", label: "Uppercase", category: "string", description: "Convert characters to UPPERCASE", requiresNumeric: false },
  { type: "lowercase", label: "Lowercase", category: "string", description: "Convert characters to lowercase", requiresNumeric: false },
  { type: "first_char", label: "First Character", category: "string", description: "Extract the first character", requiresNumeric: false },
  { type: "last_char", label: "Last Character", category: "string", description: "Extract the last character", requiresNumeric: false },
  { type: "extract_chars", label: "Extract Substring", category: "string", description: "Extract characters from start index & length", requiresNumeric: false },
  { type: "concatenate", label: "Concatenate Text", category: "string", description: "Prepend or append static text", requiresNumeric: false },
  // Math operations
  { type: "add", label: "Add (+)", category: "math", description: "Add a numeric operand", requiresNumeric: true },
  { type: "subtract", label: "Subtract (-)", category: "math", description: "Subtract a numeric operand", requiresNumeric: true },
  { type: "multiply", label: "Multiply (×)", category: "math", description: "Multiply by a numeric operand", requiresNumeric: true },
  { type: "modulo", label: "Modulo (%)", category: "math", description: "Remainder after division (non-zero divisor)", requiresNumeric: true },
  { type: "abs", label: "Absolute Value", category: "math", description: "Non-negative magnitude of a number", requiresNumeric: true },
  { type: "digit_sum", label: "Digit Sum", category: "math", description: "Sum all digits in the value", requiresNumeric: true },
  { type: "reverse_digits", label: "Reverse Digits", category: "math", description: "Reverse numeric digits (outputs numeric or string)", requiresNumeric: true },
  // Formatting operations
  { type: "leading_zeros", label: "Leading Zeros", category: "formatting", description: "Zero-pad value to target width (outputs string)", requiresNumeric: false },
  { type: "remove_spaces", label: "Remove Spaces", category: "formatting", description: "Strip all whitespace characters", requiresNumeric: false },
  { type: "pad", label: "Pad Characters", category: "formatting", description: "Pad start or end with a chosen character", requiresNumeric: false },
  { type: "separator", label: "Insert Separators", category: "formatting", description: "Insert a separator every N characters", requiresNumeric: false },
  { type: "output_format", label: "Prefix / Suffix", category: "formatting", description: "Wrap value with custom prefix/suffix", requiresNumeric: false },
];

export function describeTransformation(spec: TransformationSpec): string {
  switch (spec.type) {
    case "reverse":
      return "REVERSE";
    case "uppercase":
      return "UPPERCASE";
    case "lowercase":
      return "LOWERCASE";
    case "first_char":
      return "FIRST_CHAR";
    case "last_char":
      return "LAST_CHAR";
    case "extract_chars":
      return `EXTRACT(${spec.start}, ${spec.length})`;
    case "concatenate":
      return spec.position === "prepend"
        ? `PREPEND("${spec.value}")`
        : `APPEND("${spec.value}")`;
    case "add":
      return `ADD(${spec.operand})`;
    case "subtract":
      return `SUBTRACT(${spec.operand})`;
    case "multiply":
      return `MULTIPLY(${spec.operand})`;
    case "modulo":
      return `MODULO(${spec.divisor})`;
    case "abs":
      return "ABS";
    case "digit_sum":
      return "DIGIT_SUM";
    case "reverse_digits":
      return "REVERSE_DIGITS";
    case "leading_zeros":
      return `LEADING_ZEROS(${spec.width})`;
    case "remove_spaces":
      return "REMOVE_SPACES";
    case "pad":
      return `PAD(${spec.length}, "${spec.char}", ${spec.direction})`;
    case "separator":
      return `SEPARATOR("${spec.char}", ${spec.interval})`;
    case "output_format":
      return `WRAP("${spec.prefix}", "${spec.suffix}")`;
  }
}

function asStringValue(raw: string): TypedValue {
  return {
    raw,
    numericValue: /^-?\d+(\.\d+)?$/.test(raw) ? Number(raw) : null,
    type: "string",
  };
}

function asNumberValue(num: number): TypedValue {
  const safe = Object.is(num, -0) ? 0 : num;
  return {
    raw: String(safe),
    numericValue: safe,
    type: "number",
  };
}

function requireNumeric(input: TypedValue, opName: string):
  | { ok: true; num: number }
  | { ok: false; message: string } {
  if (input.numericValue !== null && Number.isFinite(input.numericValue)) {
    return { ok: true, num: input.numericValue };
  }
  const trimmed = input.raw.trim();
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      return { ok: true, num: parsed };
    }
  }
  return {
    ok: false,
    message: `Math operation ${opName} requires a numeric value, got "${input.raw}" (${input.type}).`,
  };
}

export function applyTransformation(
  input: TypedValue,
  spec: TransformationSpec
): { ok: true; value: TypedValue } | { ok: false; message: string; code?: "INVALID_MATH_OPERAND" | "DIVISION_BY_ZERO" } {
  switch (spec.type) {
    case "reverse": {
      const reversed = [...input.raw].reverse().join("");
      // Reversing always produces a string so leading zeros (e.g. "10" -> "01") are preserved.
      return { ok: true, value: asStringValue(reversed) };
    }
    case "uppercase":
      return { ok: true, value: asStringValue(input.raw.toUpperCase()) };
    case "lowercase":
      return { ok: true, value: asStringValue(input.raw.toLowerCase()) };
    case "first_char":
      return { ok: true, value: asStringValue(input.raw.slice(0, 1)) };
    case "last_char":
      return { ok: true, value: asStringValue(input.raw.slice(-1)) };
    case "extract_chars": {
      const start = Math.max(0, Math.trunc(spec.start));
      const length = Math.max(0, Math.min(64, Math.trunc(spec.length)));
      return { ok: true, value: asStringValue(input.raw.slice(start, start + length)) };
    }
    case "concatenate": {
      const text = spec.value.slice(0, 32);
      const next = spec.position === "prepend" ? `${text}${input.raw}` : `${input.raw}${text}`;
      return { ok: true, value: asStringValue(next) };
    }
    case "add": {
      const numCheck = requireNumeric(input, "ADD");
      if (!numCheck.ok) return { ok: false, message: numCheck.message, code: "INVALID_MATH_OPERAND" };
      if (!Number.isFinite(spec.operand)) return { ok: false, message: "ADD operand must be finite.", code: "INVALID_MATH_OPERAND" };
      return { ok: true, value: asNumberValue(numCheck.num + spec.operand) };
    }
    case "subtract": {
      const numCheck = requireNumeric(input, "SUBTRACT");
      if (!numCheck.ok) return { ok: false, message: numCheck.message, code: "INVALID_MATH_OPERAND" };
      if (!Number.isFinite(spec.operand)) return { ok: false, message: "SUBTRACT operand must be finite.", code: "INVALID_MATH_OPERAND" };
      return { ok: true, value: asNumberValue(numCheck.num - spec.operand) };
    }
    case "multiply": {
      const numCheck = requireNumeric(input, "MULTIPLY");
      if (!numCheck.ok) return { ok: false, message: numCheck.message, code: "INVALID_MATH_OPERAND" };
      if (!Number.isFinite(spec.operand)) return { ok: false, message: "MULTIPLY operand must be finite.", code: "INVALID_MATH_OPERAND" };
      return { ok: true, value: asNumberValue(numCheck.num * spec.operand) };
    }
    case "modulo": {
      const numCheck = requireNumeric(input, "MODULO");
      if (!numCheck.ok) return { ok: false, message: numCheck.message, code: "INVALID_MATH_OPERAND" };
      if (!Number.isFinite(spec.divisor) || spec.divisor === 0) {
        return { ok: false, message: "MODULO divisor cannot be zero.", code: "DIVISION_BY_ZERO" };
      }
      const rem = ((numCheck.num % spec.divisor) + Math.abs(spec.divisor)) % Math.abs(spec.divisor);
      return { ok: true, value: asNumberValue(rem) };
    }
    case "abs": {
      const numCheck = requireNumeric(input, "ABS");
      if (!numCheck.ok) return { ok: false, message: numCheck.message, code: "INVALID_MATH_OPERAND" };
      return { ok: true, value: asNumberValue(Math.abs(numCheck.num)) };
    }
    case "digit_sum": {
      const digitsOnly = input.raw.replace(/\D/g, "");
      if (!digitsOnly) {
        return {
          ok: false,
          message: `DIGIT_SUM requires at least one digit, got "${input.raw}".`,
          code: "INVALID_MATH_OPERAND",
        };
      }
      const sum = [...digitsOnly].reduce((acc, ch) => acc + Number(ch), 0);
      return { ok: true, value: asNumberValue(sum) };
    }
    case "reverse_digits": {
      const digitsOnly = input.raw.replace(/\D/g, "");
      if (!digitsOnly) {
        return {
          ok: false,
          message: `REVERSE_DIGITS requires digits, got "${input.raw}".`,
          code: "INVALID_MATH_OPERAND",
        };
      }
      const reversed = [...digitsOnly].reverse().join("");
      return { ok: true, value: asNumberValue(Number(reversed)) };
    }
    case "leading_zeros": {
      const width = Math.max(1, Math.min(32, Math.trunc(spec.width)));
      return { ok: true, value: asStringValue(input.raw.padStart(width, "0")) };
    }
    case "remove_spaces":
      return { ok: true, value: asStringValue(input.raw.replace(/\s+/g, "")) };
    case "pad": {
      const length = Math.max(1, Math.min(32, Math.trunc(spec.length)));
      const padChar = (spec.char || "0").slice(0, 1);
      const padded =
        spec.direction === "end"
          ? input.raw.padEnd(length, padChar)
          : input.raw.padStart(length, padChar);
      return { ok: true, value: asStringValue(padded) };
    }
    case "separator": {
      const interval = Math.max(1, Math.min(16, Math.trunc(spec.interval)));
      const sep = spec.char.slice(0, 4);
      if (!sep) return { ok: true, value: asStringValue(input.raw) };
      const chunks: string[] = [];
      for (let i = 0; i < input.raw.length; i += interval) {
        chunks.push(input.raw.slice(i, i + interval));
      }
      return { ok: true, value: asStringValue(chunks.join(sep)) };
    }
    case "output_format": {
      const prefix = spec.prefix.slice(0, 16);
      const suffix = spec.suffix.slice(0, 16);
      return { ok: true, value: asStringValue(`${prefix}${input.raw}${suffix}`) };
    }
  }
}
