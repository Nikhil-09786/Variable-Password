import { describe, expect, it } from "vitest";
import {
  acceptedFrames,
  checkSecret,
  compileRecipe,
  composeCode,
  extractSecret,
  informedGuesses,
  LOGIN_TEMPLATES,
  MINUTE_MS,
  renderFrame,
  repeatsDaily,
  simulateAttacks,
  type CompiledRecipe,
} from "../index";

const SECRET = "mango-tree-river";
/** Tuesday 1 December 2026, 16:30 in India. */
const NOW = new Date("2026-12-01T11:00:20Z");

function recipe(dsl: string, joinSeparator = ""): CompiledRecipe {
  const compiled = compileRecipe({ dsl, joinSeparator, timezone: "Asia/Kolkata" });
  if (!compiled.ok) throw new Error(compiled.error);
  return compiled.recipe;
}
function problem(dsl: string): string {
  const compiled = compileRecipe({ dsl, joinSeparator: "", timezone: "Asia/Kolkata" });
  return compiled.ok ? "accepted" : compiled.error;
}
const unlocks = (r: CompiledRecipe, code: string, when: Date) =>
  acceptedFrames(r, when).some((frame) => extractSecret(frame, code) === SECRET);

describe("login recipe", () => {
  it("puts the secret between the variable parts, in the user's time zone", () => {
    const r = recipe("FIRST_CHAR(DAY) + USER_CONSTANT + REVERSE(TIME) + DATE");
    expect(composeCode(renderFrame(r, NOW)!, SECRET)).toBe(`T${SECRET}036101`);
  });

  it("handles separators", () => {
    const r = recipe("TIME + USER_CONSTANT + DATE", "-");
    expect(composeCode(renderFrame(r, NOW)!, SECRET)).toBe(`1630-${SECRET}-01`);
    expect(unlocks(r, `1630-${SECRET}-01`, NOW)).toBe(true);
  });

  it("accepts one minute either side and nothing further", () => {
    const r = recipe("USER_CONSTANT + TIME");
    const code = composeCode(renderFrame(r, NOW)!, SECRET);
    const after = (minutes: number) => new Date(NOW.getTime() + minutes * MINUTE_MS);
    expect([-2, -1, 0, 1, 2].map((m) => unlocks(r, code, after(m)))).toEqual([false, true, true, true, false]);
  });

  it("works across midnight, month end and a daylight-saving change", () => {
    const r = recipe("USER_CONSTANT + TIME + DATE + MONTH");
    const typedAt = new Date("2026-12-31T18:29:50Z"); // 23:59 on 31 Dec in India
    const code = composeCode(renderFrame(r, typedAt)!, SECRET);
    expect(code).toBe(`${SECRET}23593112`);
    expect(unlocks(r, code, new Date(typedAt.getTime() + 20_000))).toBe(true);

    const ny = compileRecipe({ dsl: "USER_CONSTANT + TIME", joinSeparator: "", timezone: "America/New_York" });
    if (!ny.ok) throw new Error(ny.error);
    expect(renderFrame(ny.recipe, new Date("2027-03-14T06:59:00Z"))!.suffix).toBe("0159");
    expect(renderFrame(ny.recipe, new Date("2027-03-14T07:00:00Z"))!.suffix).toBe("0300");
  });

  it.each([
    ["TIME + DATE", "exactly once"],
    ["USER_CONSTANT + TIME + USER_CONSTANT", "exactly once"],
    ['IF DAY = "Friday" THEN USER_CONSTANT + TIME ELSE TIME END', "outside IF"],
    ["FIRST_CHAR(USER_CONSTANT) + TIME", "without transformations"],
    ["USER_CONSTANT + DATE", "change every minute"],
    ['USER_CONSTANT + IF DAY = "Friday" THEN DATE ELSE TIME END', "change every minute"],
    ["USER_CONSTANT + TIME + SECOND", "faster than anyone"],
    ["USER_CONSTANT + TIME_24H@hhmmss_padded", "faster than anyone"],
    ["USER_CONSTANT + TIME + DEVICE_CONTEXT", "simulator"],
    ["USER_CONSTANT + TIME + ADD(DAY, 1)", "lock you out"],
    ["process.exit(1)", "Unexpected"],
  ])("rejects unsafe pattern %s", (dsl, reason) => {
    expect(problem(dsl)).toContain(reason);
  });

  it("accepts every built-in template", () => {
    for (const template of LOGIN_TEMPLATES) expect(problem(template.dsl)).toBe("accepted");
  });

  it("spots patterns whose codes come back the next day", () => {
    expect(repeatsDaily(recipe("USER_CONSTANT + TIME"))).toBe(true);
    expect(repeatsDaily(recipe("USER_CONSTANT + TIME + DATE"))).toBe(false);
  });

  it("checks the secret itself", () => {
    expect(checkSecret("short")).toContain("at least 15");
    expect(checkSecret("a".repeat(20))).toContain("different");
    expect(checkSecret("has a space")).toContain("without spaces");
    expect(checkSecret(SECRET)).toBeNull();
  });
});

describe("attack simulation", () => {
  it("an attacker who saw one simple code can rebuild it later", () => {
    const later = new Date(NOW.getTime() + 95 * MINUTE_MS); // 18:05
    expect(informedGuesses([{ code: `${SECRET}1630`, at: NOW }], later, "Asia/Kolkata")).toContain(`${SECRET}1805`);
  });

  it("is reproducible, and ranks maths patterns above simple ones", () => {
    const simple = recipe("USER_CONSTANT + TIME");
    const maths = recipe(LOGIN_TEMPLATES[2]!.dsl);
    const report = simulateAttacks(simple, 60);
    expect(simulateAttacks(simple, 60)).toEqual(report);
    expect(report.replaySoon).toBe(0);
    expect(report.informed).toBeGreaterThan(0.9);
    expect(simulateAttacks(maths, 60).informed).toBeLessThan(0.2);
  });
});
