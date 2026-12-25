"use client";

import { useEffect, useState } from "react";
import { Button, Card, inputClass, Notice } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import {
  compileRecipe,
  composeCode,
  GUESSES_BEFORE_LOCK,
  informedGuesses,
  LOGIN_TEMPLATES,
  MINUTE_MS,
  renderFrame,
  simulateAttacks,
  type AttackReport,
} from "@/lib/variable-login";

const TRIALS = 100;
const EXAMPLE_SECRET = "mango-tree-river";
const CAPTURED = new Date("2026-12-01T11:00:00Z");
const LATER = new Date(CAPTURED.getTime() + 2 * 1440 * MINUTE_MS + 95 * MINUTE_MS);
const ZONE = "Asia/Kolkata";

interface Result {
  dsl: string;
  report: AttackReport;
  seen: string;
  needed: string;
  guesses: string[];
}

function runLab(dsl: string): Result | string {
  const compiled = compileRecipe({ dsl, joinSeparator: "", timezone: ZONE });
  if (!compiled.ok) return compiled.error;
  const seen = composeCode(renderFrame(compiled.recipe, CAPTURED)!, EXAMPLE_SECRET);
  return {
    dsl,
    report: simulateAttacks(compiled.recipe, TRIALS),
    seen,
    needed: composeCode(renderFrame(compiled.recipe, LATER)!, EXAMPLE_SECRET),
    guesses: informedGuesses([{ code: seen, at: CAPTURED }], LATER, ZONE),
  };
}

function Rate({ label, note, value }: { label: string; note: string; value: number }) {
  const percent = Math.round(value * 100);
  const tone = percent >= 50 ? "text-rose-300" : percent >= 5 ? "text-amber-300" : "text-emerald-300";
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
      <p className="text-sm font-medium text-slate-200">{label}</p>
      <p className={`mt-1 text-3xl font-bold tabular-nums ${tone}`}>{percent}%</p>
      <p className="mt-1 text-xs leading-relaxed text-slate-400">{note}</p>
    </div>
  );
}

export default function LabPage() {
  const [dsl, setDsl] = useState(LOGIN_TEMPLATES[1]!.dsl);
  const [result, setResult] = useState<Result | string | null>(null);
  useEffect(() => setResult(runLab(LOGIN_TEMPLATES[1]!.dsl)), []);

  const pick = (next: string) => {
    setDsl(next);
    setResult(runLab(next));
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-5 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Attack Lab</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">
            Someone watches you type your password. How often can they get in later? Pick a pattern, or write your own, and the lab attacks it {TRIALS} times.
          </p>
        </div>

        <Card>
          <div className="flex flex-wrap gap-2">
            {LOGIN_TEMPLATES.map((template) => (
              <Button key={template.id} tone="quiet" aria-pressed={template.dsl === dsl} className={template.dsl === dsl ? "!border-sky-400 !bg-sky-500/20" : ""} onClick={() => pick(template.dsl)}>
                {template.name}
              </Button>
            ))}
          </div>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-slate-200">Pattern rule</span>
            <textarea value={dsl} onChange={(e) => setDsl(e.target.value)} rows={Math.min(8, dsl.split("\n").length + 1)} spellCheck={false} className={`${inputClass} font-mono text-xs leading-relaxed`} />
          </label>
          <Button onClick={() => setResult(runLab(dsl))}>Attack this pattern</Button>
        </Card>

        {typeof result === "string" && <Notice tone="error">{result}</Notice>}

        {result && typeof result !== "string" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="lab-results">
              <Rate label="Same code, 5 minutes later" note="A normal password would score 100% here." value={result.report.replaySoon} />
              <Rate label="Same code, next day, same time" note="High when the pattern has no date in it." value={result.report.replayNextDay} />
              <Rate label="Clever thief, saw 1 code" note={`Knows how UVAS works and gets ${GUESSES_BEFORE_LOCK} guesses, up to 30 days later.`} value={result.report.informed} />
              <Rate label="Clever thief, saw 2 codes" note="Comparing two codes gives most patterns away." value={result.report.informedTwice} />
            </div>
            <Card title="One attack, step by step" note={`Example secret: ${EXAMPLE_SECRET}. Seen on Tuesday 1 December at 16:30, attacked on Thursday at 18:05.`}>
              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-slate-400">The attacker saw</dt>
                  <dd className="break-all font-mono text-slate-100">{result.seen}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Password needed on Thursday</dt>
                  <dd className="break-all font-mono text-slate-100">{result.needed}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">Their guesses</dt>
                  <dd className="mt-1 space-y-1">
                    {result.guesses.map((guess) => (
                      <p key={guess} className={`break-all font-mono ${guess === result.needed ? "text-rose-300" : "text-slate-400"}`}>
                        {guess} {guess === result.needed && <span className="font-sans font-semibold">gets in</span>}
                      </p>
                    ))}
                  </dd>
                </div>
              </dl>
            </Card>
          </>
        )}

        <Card title="What this does and doesn't prove">
          <p className="text-sm leading-relaxed text-slate-300">
            A pattern stops a copied password from being used again, but it does not stop someone patient enough to see two. A cleverer thief than this one would do better still. That is why UVAS adds a passkey: with one on the account, even a correct variable password does not open it.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
