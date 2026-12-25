/** Reproduces the numbers in docs/THREAT_MODEL.md: npm run attack:sim */
import { compileRecipe, LOGIN_TEMPLATES, simulateAttacks } from "../src/lib/variable-login";

const trials = Number(process.argv[2] ?? 1000);
const percent = (value: number) => `${(value * 100).toFixed(1)}%`.padStart(8);

console.log(`${trials} stolen codes per pattern, 5 guesses each, fixed seed\n`);
console.log("Pattern".padEnd(20), "replay +5min", "replay +1day", "saw 1 code", "saw 2 codes");
for (const template of LOGIN_TEMPLATES) {
  const compiled = compileRecipe({ dsl: template.dsl, joinSeparator: "", timezone: "Asia/Kolkata" });
  if (!compiled.ok) throw new Error(`${template.name}: ${compiled.error}`);
  const report = simulateAttacks(compiled.recipe, trials);
  console.log(
    template.name.padEnd(20),
    percent(report.replaySoon).padStart(12),
    percent(report.replayNextDay).padStart(12),
    percent(report.informed).padStart(10),
    percent(report.informedTwice).padStart(11)
  );
}
