import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIMULATION_CONTEXT,
  evaluatePattern,
  parseExpressionDsl,
  serializeAstToDsl,
  type SimulationContext,
} from "../index";

const at4pm: SimulationContext = { ...DEFAULT_SIMULATION_CONTEXT, date: "2026-12-01", time: "16:30:45" };

function parse(dsl: string) {
  const parsed = parseExpressionDsl(dsl);
  if (!parsed.ok) throw new Error(parsed.error);
  return parsed.ast;
}

function roundTrip(dsl: string) {
  return parse(serializeAstToDsl(parse(dsl)));
}

describe("DSL round trip (saving a pattern must not change its meaning)", () => {
  it("keeps the format of a variable used inside a condition", () => {
    const dsl = 'IF HOUR@12h_numeric = 4 THEN "afternoon" ELSE "other" END';
    expect(evaluatePattern(parse(dsl), at4pm).output).toBe("afternoon");
    expect(evaluatePattern(roundTrip(dsl), at4pm).output).toBe("afternoon");
  });

  it("escapes quotes inside condition text", () => {
    const dsl = 'IF DAY = "a\\"b" THEN "x" ELSE "y" END';
    expect(evaluatePattern(roundTrip(dsl), at4pm).output).toBe("y");
  });

  it("accepts negative numbers", () => {
    const ast = parse("ADD(DATE, -5)");
    expect(evaluatePattern(ast, at4pm).output).toBe("-4");
    expect(evaluatePattern(roundTrip("ADD(DATE, -5)"), at4pm).output).toBe("-4");
  });

  it("rejects an unknown format in a condition instead of silently ignoring it", () => {
    expect(parseExpressionDsl('IF HOUR@nope = 4 THEN "a" END').ok).toBe(false);
  });
});
