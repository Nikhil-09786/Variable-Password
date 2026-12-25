"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { COMMON_TIMEZONES, serializeAstToDsl } from "@/lib/pattern-engine";
import { loadPatterns } from "@/lib/storage/pattern-store";
import {
  checkSecret,
  compileRecipe,
  LOGIN_TEMPLATES,
  renderFrame,
  repeatsDaily,
  simulateAttacks,
  type LoginTemplate,
} from "@/lib/variable-login";
import { Field, inputClass, Notice, useNow } from "./ui";

export interface PatternDraft {
  dsl: string;
  joinSeparator: string;
  timezone: string;
  secret: string;
  code: string;
}

export const emptyDraft: PatternDraft = {
  dsl: LOGIN_TEMPLATES[2]!.dsl,
  joinSeparator: "",
  timezone: "UTC",
  secret: "",
  code: "",
};

type Choice = LoginTemplate & { joinSeparator?: string };

export function PatternForm({ draft, onChange }: { draft: PatternDraft; onChange: (draft: PatternDraft) => void }) {
  const now = useNow();
  const [showSecret, setShowSecret] = useState(false);
  const [saved, setSaved] = useState<Choice[]>([]);
  const [deviceZone, setDeviceZone] = useState("UTC");
  const { dsl, joinSeparator, timezone } = draft;

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
    setDeviceZone(zone);
    onChange({ ...draft, timezone: draft.timezone === "UTC" ? zone : draft.timezone });
    setSaved(
      loadPatterns()
        .map((p) => ({ id: p.id, name: p.name, dsl: serializeAstToDsl(p.ast), joinSeparator: p.ast.joinSeparator, hint: "From your Pattern Studio." }))
        .filter((p) => compileRecipe({ dsl: p.dsl, joinSeparator: p.joinSeparator, timezone: zone }).ok)
    );
    // Runs once: fills in values that only the browser knows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const compiled = useMemo(() => compileRecipe({ dsl, joinSeparator, timezone }), [dsl, joinSeparator, timezone]);
  const [strength, setStrength] = useState<{ daily: boolean; oneCode: number } | null>(null);
  useEffect(() => {
    setStrength(null);
    if (!compiled.ok) return;
    // Waits for a pause in typing, because the simulation takes a moment.
    const timer = setTimeout(
      () => setStrength({ daily: repeatsDaily(compiled.recipe), oneCode: simulateAttacks(compiled.recipe, 20).informed }),
      500
    );
    return () => clearTimeout(timer);
  }, [compiled]);
  const frame = compiled.ok && now ? renderFrame(compiled.recipe, now) : null;
  const secretProblem = draft.secret ? checkSecret(draft.secret) : null;
  const choices: Choice[] = [...LOGIN_TEMPLATES, ...saved];
  const chosen = choices.find((c) => c.dsl === dsl && (c.joinSeparator ?? "") === joinSeparator);

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-200">Pattern</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {choices.map((choice) => (
            <button
              key={choice.id}
              type="button"
              aria-pressed={chosen?.id === choice.id}
              onClick={() => onChange({ ...draft, dsl: choice.dsl, joinSeparator: choice.joinSeparator ?? "", code: "" })}
              className={`rounded-xl border p-3 text-left transition ${
                chosen?.id === choice.id ? "border-sky-400 bg-sky-500/10" : "border-slate-700 bg-slate-950/60 hover:border-slate-500"
              }`}
            >
              <span className="block text-sm font-semibold text-slate-100">{choice.name}</span>
              <span className="mt-1 block text-xs leading-relaxed text-slate-400">{choice.hint}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-200">Pattern rule (edit to make it yours)</span>
        <textarea
          value={dsl}
          onChange={(e) => onChange({ ...draft, dsl: e.target.value, code: "" })}
          rows={Math.min(8, dsl.split("\n").length + 1)}
          spellCheck={false}
          className={`${inputClass} font-mono text-xs leading-relaxed`}
        />
      </label>
      {!compiled.ok && <Notice tone="error">{compiled.error}</Notice>}

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-slate-200">Time zone</span>
        <select value={timezone} onChange={(e) => onChange({ ...draft, timezone: e.target.value, code: "" })} className={inputClass}>
          {[...new Set([timezone, deviceZone, ...COMMON_TIMEZONES])].map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </label>

      <div className="relative">
        <Field
          label="Secret part (this stays constant)"
          type={showSecret ? "text" : "password"}
          autoComplete="off"
          value={draft.secret}
          onChange={(e) => onChange({ ...draft, secret: e.target.value })}
          className="pr-11 font-mono"
          hint={secretProblem ?? "At least 15 characters. Three random words work well, like lamp-river-goat."}
        />
        <button
          type="button"
          onClick={() => setShowSecret(!showSecret)}
          aria-label={showSecret ? "Hide secret" : "Show secret"}
          className="absolute right-2 top-[31px] rounded-lg p-1.5 text-slate-400 hover:text-slate-100"
        >
          {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>

      {frame && now && (
        <div className="rounded-xl border border-slate-800 bg-black/40 p-4">
          <p className="text-xs text-slate-400">
            Your password right now. It changes in {60 - now.getSeconds()} s.
          </p>
          <p data-testid="live-code" className="mt-2 break-all font-mono text-xl font-semibold">
            <span className="text-sky-300">{frame.prefix}</span>
            <span className="text-slate-300">{draft.secret ? (showSecret ? draft.secret : "•".repeat(draft.secret.length)) : "secret"}</span>
            <span className="text-sky-300">{frame.suffix}</span>
          </p>
          <p className="mt-2 text-xs text-slate-400">
            <span className="text-sky-300">Blue</span> changes with the clock. Grey is your secret.
          </p>
        </div>
      )}

      {strength && (strength.daily || strength.oneCode >= 0.2) && (
        <Notice tone="warning">
          {strength.oneCode >= 0.2 ? "Easy to work out: someone who sees one code can often guess the next. " : ""}
          {strength.daily ? "It has no date, so a code seen today works again tomorrow at the same time. " : ""}
          Add your own numbers, such as ADD(MINUTE, 23).
        </Notice>
      )}
      <p className="text-xs leading-relaxed text-slate-400">
        Someone who sees two of your codes can usually work out any pattern. Add a passkey after signing up, and that no longer matters.
      </p>

      <Field
        label="Practice: type your full password for this minute"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="none"
        value={draft.code}
        onChange={(e) => onChange({ ...draft, code: e.target.value })}
        className="font-mono"
        hint="This makes sure you can produce it before you rely on it."
      />
    </div>
  );
}
