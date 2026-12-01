import { describe, expect, it } from "vitest";
import {
  DEFAULT_SIMULATION_CONTEXT,
  evaluatePattern,
  MAX_AST_DEPTH,
  parseExpressionDsl,
  PATTERN_TEMPLATES,
  serializeAstToDsl,
  type PatternAst,
  type SimulationContext,
} from "../index";

const dec1Ctx: SimulationContext = {
  ...DEFAULT_SIMULATION_CONTEXT,
  date: "2026-12-01", // Tuesday
  time: "16:30:45",
  timezone: "Asia/Kolkata",
};

describe("UVAS Pattern Evaluation Engine", () => {
  it("evaluates classic TIME + DATE + MONTH + YEAR and preserves leading zeros", () => {
    const template = PATTERN_TEMPLATES[0]!;
    const result = evaluatePattern(template.ast, dec1Ctx);
    expect(result.ok).toBe(true);
    expect(result.output).toBe("163001122026");
    expect(result.outputType).toBe("string");
  });

  it("evaluates FIRST_LETTER(DAY) + REVERSE(DATE) + TIME + ROMAN(MONTH)", () => {
    const template = PATTERN_TEMPLATES[1]!;
    const result = evaluatePattern(template.ast, dec1Ctx);
    expect(result.ok).toBe(true);
    // Tuesday -> T, Date 01 reversed -> 10, Time -> 1630, Month 12 -> XII
    expect(result.output).toBe("T101630XII");
  });

  it("preserves leading zeros when reversing 1630 -> 0361", () => {
    const parsed = parseExpressionDsl("REVERSE(TIME)");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const result = evaluatePattern(parsed.ast, dec1Ctx);
    expect(result.ok).toBe(true);
    expect(result.output).toBe("0361");
    expect(result.outputType).toBe("string");
  });

  it("distinguishes numeric vs string outputs cleanly", () => {
    const numAst: PatternAst = {
      joinSeparator: "",
      blocks: [
        {
          id: "b1",
          kind: "variable",
          variableId: "date",
          formatId: "d_numeric",
          transformations: [{ type: "add", operand: 9 }],
        },
      ],
    };
    const numResult = evaluatePattern(numAst, dec1Ctx);
    expect(numResult.ok).toBe(true);
    expect(numResult.output).toBe("10");
    expect(numResult.outputType).toBe("number");

    const strAst: PatternAst = {
      joinSeparator: "",
      blocks: [
        {
          id: "b2",
          kind: "variable",
          variableId: "date",
          formatId: "dd_padded",
          transformations: [],
        },
      ],
    };
    const strResult = evaluatePattern(strAst, dec1Ctx);
    expect(strResult.ok).toBe(true);
    expect(strResult.output).toBe("01");
    expect(strResult.outputType).toBe("string");
  });

  it("evaluates conditional IF / ELSE branches accurately on Friday vs Tuesday", () => {
    const fridayTpl = PATTERN_TEMPLATES[2]!;

    // Tuesday -> ELSE branch (MONTH + TIME + DATE = 12163001)
    const tuesdayRes = evaluatePattern(fridayTpl.ast, dec1Ctx);
    expect(tuesdayRes.ok).toBe(true);
    expect(tuesdayRes.output).toBe("12163001");
    expect(tuesdayRes.conditionTraces.some((c) => c.branchLabel === "IF" && !c.matched)).toBe(true);
    expect(tuesdayRes.conditionTraces.some((c) => c.branchLabel === "ELSE" && c.matched)).toBe(true);

    // Friday 2026-12-04 -> IF branch (TIME + DATE + MONTH = 16300412)
    const fridayRes = evaluatePattern(fridayTpl.ast, { ...dec1Ctx, date: "2026-12-04" });
    expect(fridayRes.ok).toBe(true);
    expect(fridayRes.output).toBe("16300412");
  });

  it("supports compound AND / OR / NOT and IS EVEN conditions", () => {
    const dsl = `
      IF HOUR >= 12 AND NOT (DATE IS EVEN) THEN
        TIME@12h_compact + "-" + DIGIT_SUM(YEAR)
      ELSE
        TIME@24h_compact
      END
    `;
    const parsed = parseExpressionDsl(dsl);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    // 2026-12-01 16:30 -> HOUR=16 >= 12, DATE=01 is odd => 0430-10
    const res = evaluatePattern(parsed.ast, dec1Ctx);
    expect(res.ok).toBe(true);
    expect(res.output).toBe("0430-10");
  });

  it("guards against division by zero and non-numeric math errors", () => {
    const divZero = parseExpressionDsl("MODULO(HOUR, 0)");
    expect(divZero.ok).toBe(true);
    if (divZero.ok) {
      const res = evaluatePattern(divZero.ast, dec1Ctx);
      expect(res.ok).toBe(false);
      expect(res.errors[0]?.code).toBe("DIVISION_BY_ZERO");
    }

    const alphaMath = parseExpressionDsl("ADD(DAY_OF_WEEK, 5)");
    expect(alphaMath.ok).toBe(true);
    if (alphaMath.ok) {
      const res = evaluatePattern(alphaMath.ast, dec1Ctx);
      expect(res.ok).toBe(false);
      expect(res.errors[0]?.code).toBe("INVALID_MATH_OPERAND");
    }
  });

  it("enforces privacy toggle on device_context variable", () => {
    const parsed = parseExpressionDsl("DEVICE_CONTEXT");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const blocked = evaluatePattern(parsed.ast, { ...dec1Ctx, allowDeviceContext: false });
    expect(blocked.ok).toBe(false);
    expect(blocked.errors[0]?.code).toBe("PRIVACY_DISABLED");

    const allowed = evaluatePattern(parsed.ast, {
      ...dec1Ctx,
      allowDeviceContext: true,
      deviceContext: "MACBOOK",
    });
    expect(allowed.ok).toBe(true);
    expect(allowed.output).toBe("MACBOOK");
  });

  it("rejects arbitrary JavaScript/Python injection in the restricted DSL", () => {
    const jsAttack = parseExpressionDsl("process.exit(1)");
    expect(jsAttack.ok).toBe(false);

    const evalAttack = parseExpressionDsl('eval("alert(1)")');
    expect(evalAttack.ok).toBe(false);
  });

  it("prevents infinite nesting beyond MAX_AST_DEPTH", () => {
    let block: PatternAst["blocks"][number] = {
      id: "leaf",
      kind: "constant",
      value: "OK",
      valueType: "string",
      transformations: [],
    };
    for (let i = 0; i <= MAX_AST_DEPTH + 1; i++) {
      block = {
        id: `nest_${i}`,
        kind: "conditional",
        branches: [
          {
            id: `br_${i}`,
            condition: {
              kind: "comparison",
              left: { kind: "literal", value: "1" },
              operator: "equals",
              right: { kind: "literal", value: "1" },
            },
            blocks: [block],
          },
        ],
        elseBlocks: [],
      };
    }

    const res = evaluatePattern({ blocks: [block], joinSeparator: "" }, dec1Ctx);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.code === "MAX_DEPTH_EXCEEDED")).toBe(true);
  });

  it("serializes AST to restricted DSL and parses it back equivalently", () => {
    const tpl = PATTERN_TEMPLATES[2]!;
    const dsl = serializeAstToDsl(tpl.ast);
    const reparsed = parseExpressionDsl(dsl, tpl.ast.joinSeparator);
    expect(reparsed.ok).toBe(true);
    if (!reparsed.ok) return;

    const r1 = evaluatePattern(tpl.ast, dec1Ctx);
    const r2 = evaluatePattern(reparsed.ast, dec1Ctx);
    expect(r1.output).toBe(r2.output);
  });
});
