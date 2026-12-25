import {
  extractVariableValue,
  parseSimulationDateTime,
  VARIABLE_LIBRARY,
  type ParsedDateTimeParts,
  type VariableId,
} from "@/lib/pattern-engine";
import { contextAt } from "./clock";
import { acceptedFrames, composeCode, extractSecret, MIN_SECRET_LENGTH, MINUTE_MS, renderFrame, type CompiledRecipe } from "./recipe";

/** Guesses an attacker gets before the account limit stops them. Mirrors the server limit. */
export const GUESSES_BEFORE_LOCK = 5;

const SKIPPED = new Set(["user_constant", "session_counter", "device_context", "second"]);

export interface Capture {
  code: string;
  at: Date;
}

/** One explanation for a piece of a code: what it shows at each moment. */
type Rendering = string[];

const reverse = (value: string) => [...value].reverse().join("");

function partsAt(instant: Date, timezone: string): ParsedDateTimeParts {
  const parsed = parseSimulationDateTime(contextAt(instant, timezone));
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.parts;
}

/** Everything the date and time variables could have shown at the given moments. */
function renderings(moments: Date[], timezone: string): Rendering[] {
  const at = moments.map((instant) => ({ parts: partsAt(instant, timezone), ctx: contextAt(instant, timezone) }));
  const found = new Map<string, Rendering>();
  const add = (rendering: Rendering) => void found.set(rendering.join("\0"), rendering);
  const values = (id: VariableId, format: string): string[] | null => {
    const results = at.map(({ parts, ctx }) => extractVariableValue(id, format, parts, ctx));
    return results.every((r) => r.ok) ? results.map((r) => (r.ok ? r.value.raw : "")) : null;
  };

  for (const variable of VARIABLE_LIBRARY) {
    if (SKIPPED.has(variable.id)) continue;
    for (const format of variable.formats) {
      const plain = values(variable.id, format.id);
      if (!plain || plain[0]!.length < 2) continue;
      add(plain);
      add(plain.map(reverse));
      add(plain.map((value) => value.toUpperCase()));
    }
  }
  // Single letters are only worth guessing for names: first letter of the weekday or month.
  for (const [id, format] of [["day_of_week", "full"], ["month", "full_name"]] as const) {
    const names = values(id, format);
    if (names) add(names.map((name) => name.charAt(0)));
  }
  return [...found.values()];
}

/**
 * An attacker who saw one or more full codes, knows when each was typed, and
 * knows how this app works. They explain pieces of the first code as date or time
 * values, or as such a value plus a fixed number, and treat the rest as the
 * constant. Explanations that do not also produce the other codes are dropped.
 * Returns their best guesses for a later moment, in order.
 */
export function informedGuesses(captures: Capture[], later: Date, timezone: string, limit = GUESSES_BEFORE_LOCK): string[] {
  type Hypothesis = { texts: string[]; score: number };
  const BEAM = 60;
  const [first, ...others] = captures;
  if (!first) return [];
  const { code } = first;
  const moments = [...captures.map((capture) => capture.at), later];
  const dictionary = renderings(moments, timezone);
  const parts = moments.map((moment) => partsAt(moment, timezone));
  const counters = [
    parts.map((p) => p.hour * 100 + p.minute),
    parts.map((p) => p.minute),
    parts.map((p) => p.hour),
    parts.map((p) => p.day),
    parts.map((p) => p.month),
  ];

  // texts[0..n-1] are the other captured codes being rebuilt; the last is the guess.
  const best: Hypothesis[][] = Array.from({ length: code.length + 1 }, () => []);
  best[0] = [{ texts: moments.slice(1).map(() => ""), score: 0 }];
  const top = (list: Hypothesis[], size: number) => {
    const unique = new Map<string, Hypothesis>();
    for (const h of list) {
      const key = h.texts.join("\0");
      const known = unique.get(key);
      if (!known || known.score < h.score) unique.set(key, h);
    }
    return [...unique.values()].sort((x, y) => y.score - x.score).slice(0, size);
  };

  for (let i = 0; i < code.length; i++) {
    const beam = top(best[i]!, BEAM);
    const extend = (length: number, pieces: string[], score: number) => {
      for (const h of beam) {
        const texts = h.texts.map((text, k) => text + pieces[k]!);
        if (others.every((other, k) => other.code.startsWith(texts[k]!))) {
          best[i + length]!.push({ texts, score: h.score + score });
        }
      }
    };

    extend(1, moments.slice(1).map(() => code[i]!), 0);
    for (const [before, ...after] of dictionary) {
      if (code.startsWith(before!, i)) extend(before!.length, after, before!.length ** 2);
    }
    for (const length of [1, 2, 3, 4]) {
      const digits = code.slice(i, i + length);
      if (digits.length !== length || !/^[1-9]\d*$/.test(digits)) continue;
      for (const counter of counters) {
        const shifted = counter.slice(1).map((value) => Number(digits) + value - counter[0]!);
        // Costs score: a plain digit is more likely to belong to the secret than to hide a sum.
        if (shifted.every((value) => value >= 0)) extend(length, shifted.map(String), -1);
      }
    }
  }

  const consistent = top(best[code.length]!, Infinity).filter((h) => others.every((other, k) => h.texts[k] === other.code));
  // A rule with IF can look different on the two days. Then fall back to the newest code alone.
  if (!consistent.length && others.length) return informedGuesses([captures.at(-1)!], later, timezone, limit);
  return [...new Set(consistent.map((h) => h.texts.at(-1)!))].slice(0, limit);
}

export interface AttackReport {
  trials: number;
  /** Share of stolen codes still accepted when typed again after 5 minutes. */
  replaySoon: number;
  /** Share accepted when typed again exactly one day later. */
  replayNextDay: number;
  /** Share of accounts opened by the informed attacker who saw one code. */
  informed: number;
  /** The same attacker after seeing a second code from another moment. */
  informedTwice: number;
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
  let informedTwice = 0;
  for (let i = 0; i < trials; i++) {
    const secret = Array.from({ length: MIN_SECRET_LENGTH }, () => ALPHABET[Math.floor(random() * ALPHABET.length)]).join("");
    const captured = new Date(Date.UTC(2027, 0, 1) + Math.floor(random() * 365 * 1440) * MINUTE_MS);
    const later = new Date(captured.getTime() + Math.floor(5 + random() * 30 * 1440) * MINUTE_MS);
    const frame = renderFrame(recipe, captured);
    if (!frame) continue;
    const code = composeCode(frame, secret);

    if (opens(code, secret, new Date(captured.getTime() + 5 * MINUTE_MS))) soon += 1;
    if (opens(code, secret, new Date(captured.getTime() + 1440 * MINUTE_MS))) nextDay += 1;
    const getsIn = (captures: Capture[]) =>
      informedGuesses(captures, later, recipe.timezone).some((guess) => opens(guess, secret, later));
    const seen = { code, at: captured };
    if (getsIn([seen])) informed += 1;

    const earlier = new Date(captured.getTime() - Math.floor(60 + random() * 7 * 1440) * MINUTE_MS);
    const earlierFrame = renderFrame(recipe, earlier);
    if (earlierFrame && getsIn([{ code: composeCode(earlierFrame, secret), at: earlier }, seen])) informedTwice += 1;
  }
  return { trials, replaySoon: soon / trials, replayNextDay: nextDay / trials, informed: informed / trials, informedTwice: informedTwice / trials };
}
