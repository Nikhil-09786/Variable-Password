import {
  extractVariableValue,
  parseSimulationDateTime,
  VARIABLE_LIBRARY,
  type ParsedDateTimeParts,
} from "@/lib/pattern-engine";
import { contextAt } from "./clock";
import { acceptedFrames, composeCode, extractSecret, MINUTE_MS, renderFrame, type CompiledRecipe } from "./recipe";

/** Guesses an attacker gets before the account limit stops them. Mirrors the server limit. */
export const GUESSES_BEFORE_LOCK = 5;

const SKIPPED = new Set(["user_constant", "session_counter", "device_context", "second"]);

interface Rendering {
  before: string;
  after: string;
}

const reverse = (value: string) => [...value].reverse().join("");

function partsAt(instant: Date, timezone: string): ParsedDateTimeParts {
  const parsed = parseSimulationDateTime(contextAt(instant, timezone));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.parts;
}

/** Everything the date and time variables could have produced, then and later. */
function renderings(captured: Date, later: Date, timezone: string): Rendering[] {
  const [a, b] = [captured, later].map((instant) => ({
    parts: partsAt(instant, timezone),
    ctx: contextAt(instant, timezone),
  }));
  const found = new Map<string, Rendering>();
  for (const variable of VARIABLE_LIBRARY) {
    if (SKIPPED.has(variable.id)) continue;
    for (const format of variable.formats) {
      const x = extractVariableValue(variable.id, format.id, a!.parts, a!.ctx);
      const y = extractVariableValue(variable.id, format.id, b!.parts, b!.ctx);
      if (!x.ok || !y.ok) continue;
      for (const change of [(v: string) => v, reverse, (v: string) => v.toUpperCase()]) {
        const rendering = { before: change(x.value.raw), after: change(y.value.raw) };
        if (rendering.before.length >= 2) found.set(`${rendering.before}\0${rendering.after}`, rendering);
      }
    }
  }
  // Single letters are only worth guessing for names: first letter of the weekday or month.
  for (const id of ["day_of_week", "month"] as const) {
    const format = id === "month" ? "full_name" : "full";
    const x = extractVariableValue(id, format, a!.parts, a!.ctx);
    const y = extractVariableValue(id, format, b!.parts, b!.ctx);
    if (x.ok && y.ok) {
      const rendering = { before: x.value.raw.charAt(0), after: y.value.raw.charAt(0) };
      found.set(`${rendering.before}\0${rendering.after}`, rendering);
    }
  }
  return [...found.values()];
}

/**
 * An attacker who saw ONE full code, knows when it was typed, and knows how this
 * app works. They explain pieces of the code as date/time values (or the time
 * plus a fixed number), treat the rest as the constant, and rebuild the code for
 * a later moment. Returns their best guesses in order.
 */
export function informedGuesses(
  code: string,
  captured: Date,
  later: Date,
  timezone: string,
  limit = GUESSES_BEFORE_LOCK
): string[] {
  type Hypothesis = { text: string; score: number };
  const BEAM = 60;
  const dictionary = renderings(captured, later, timezone);
  const from = partsAt(captured, timezone);
  const to = partsAt(later, timezone);
  const timeShift = to.hour * 100 + to.minute - (from.hour * 100 + from.minute);

  const best: Hypothesis[][] = Array.from({ length: code.length + 1 }, () => []);
  best[0] = [{ text: "", score: 0 }];

  for (let i = 0; i < code.length; i++) {
    const byText = new Map<string, Hypothesis>();
    for (const h of best[i]!) {
      const known = byText.get(h.text);
      if (!known || known.score < h.score) byText.set(h.text, h);
    }
    const beam = [...byText.values()].sort((x, y) => y.score - x.score).slice(0, BEAM);
    const extend = (length: number, text: string, score: number) => {
      for (const h of beam) best[i + length]!.push({ text: h.text + text, score: h.score + score });
    };

    extend(1, code[i]!, 0);
    for (const { before, after } of dictionary) {
      if (code.startsWith(before, i)) extend(before.length, after, before.length ** 2);
    }
    for (const length of [3, 4]) {
      const digits = code.slice(i, i + length);
      if (digits.length === length && /^[1-9]\d+$/.test(digits)) {
        const shifted = Number(digits) + timeShift;
        if (shifted >= 0) extend(length, String(shifted), length);
      }
    }
  }

  const ranked = best[code.length]!.sort((x, y) => y.score - x.score);
  return [...new Set(ranked.map((h) => h.text))].slice(0, limit);
}

export interface AttackReport {
  trials: number;
  /** Share of stolen codes still accepted when typed again after 5 minutes. */
  replaySoon: number;
  /** Share accepted when typed again exactly one day later. */
  replayNextDay: number;
  /** Share of accounts opened by the informed attacker within the guess limit. */
  informed: number;
}

/** Small seeded generator, so published numbers can be reproduced. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

export function simulateAttacks(recipe: CompiledRecipe, trials: number, seed = 1907): AttackReport {
  const random = seededRandom(seed);
  const opens = (code: string, secret: string, when: Date) =>
    acceptedFrames(recipe, when).some((frame) => extractSecret(frame, code) === secret);

  let soon = 0;
  let nextDay = 0;
  let informed = 0;
  for (let i = 0; i < trials; i++) {
    const secret = Array.from({ length: 10 }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join("");
    const captured = new Date(Date.UTC(2027, 0, 1) + Math.floor(random() * 365 * 1440) * MINUTE_MS);
    const later = new Date(captured.getTime() + Math.floor(5 + random() * 30 * 1440) * MINUTE_MS);
    const frame = renderFrame(recipe, captured);
    if (!frame) continue;
    const code = composeCode(frame, secret);

    if (opens(code, secret, new Date(captured.getTime() + 5 * MINUTE_MS))) soon += 1;
    if (opens(code, secret, new Date(captured.getTime() + 1440 * MINUTE_MS))) nextDay += 1;
    if (informedGuesses(code, captured, later, recipe.timezone).some((guess) => opens(guess, secret, later))) {
      informed += 1;
    }
  }
  return { trials, replaySoon: soon / trials, replayNextDay: nextDay / trials, informed: informed / trials };
}
