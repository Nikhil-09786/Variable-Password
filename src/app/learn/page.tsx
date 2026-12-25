"use client";

import Link from "next/link";
import { useState } from "react";
import { Button, useNow } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import { compileRecipe, renderFrame } from "@/lib/variable-login";

const SECRET = "lamp-river-goat";
const compiled = compileRecipe({ dsl: "USER_CONSTANT + ADD(MINUTE, 23) + DATE", joinSeparator: "", timezone: "UTC" });

const IDEAS = [
  {
    title: "The changing password",
    like: "A doorman asks for a secret phrase, plus something worked out from the clock on the wall. A spy who overhears you at 4:30 repeats it at 4:35 and is turned away, because the clock has moved.",
    real: "Your secret stays the same. The rest comes from the time and date, using a rule you chose. UVAS accepts the current minute and one either side.",
    term: "Time-based credential",
  },
  {
    title: "Storing your secret without knowing it",
    like: "You can turn an orange into juice, but not juice back into an orange. The doorman keeps only the juice. When you arrive he squeezes your orange and compares.",
    real: "UVAS stores a scrambled form that can't be reversed. The scrambling is slow on purpose, so testing millions of guesses takes a thief a very long time.",
    term: "Hashing with scrypt",
  },
  {
    title: "The missing ingredient",
    like: "A restaurant writes its recipes in a book, but the chef keeps one spice in his pocket. Steal the book and the dish still won't taste right.",
    real: "One extra key is mixed in before scrambling and is kept outside the database. A stolen database alone is not enough to start guessing.",
    term: "Pepper",
  },
  {
    title: "Each password works once",
    like: "A cinema tears your ticket at the door. Picking up the torn half doesn't get anyone else in.",
    real: "After a correct sign-in, that minute's changing part is marked as used. If two people send the same password at the same instant, the database lets exactly one through.",
    term: "Replay protection",
  },
  {
    title: "Stopping endless guesses",
    like: "A cash machine keeps your card after a few wrong PINs, so nobody can stand there trying all of them.",
    real: "Five wrong tries lock password sign-in for that account for up to 10 minutes. Each try is counted before it is checked, so sending many at once doesn't help.",
    term: "Rate limiting",
  },
  {
    title: "Passkeys",
    like: "A king proves a letter is his by pressing his ring into wax. He never lends anyone the ring. Each letter needs a fresh seal, so an old one can't be reused.",
    real: "Your phone or laptop holds a key that never leaves it. UVAS sends a new random message, your device signs it, and UVAS checks the signature. The key only answers to the real site, so a fake login page gets nothing useful.",
    term: "WebAuthn, public-key cryptography",
  },
  {
    title: "Recovery codes",
    like: "Spare house keys that you keep somewhere safe, except that each one melts after opening the door once.",
    real: "Ten codes that replace a lost passkey, one use each. You still need your variable password, so finding a code is not enough.",
    term: "Backup factor",
  },
  {
    title: "Sign in with UVAS",
    like: "A hotel doesn't check your birth certificate. It trusts your passport, because it trusts the office that issued it.",
    real: "Other sites send you to UVAS, which checks you and returns a short signed note. The site can verify the signature, and never sees your password.",
    term: "OpenID Connect",
  },
  {
    title: "Proving who asked",
    like: "You tear a banknote in half, hand one half to the cloakroom and keep the other. Someone who steals the ticket still can't show your half.",
    real: "The site keeps a random value and sends UVAS only a scrambled copy. To finish the sign-in it must show the original, so a stolen code is worthless.",
    term: "PKCE",
  },
  {
    title: "The Attack Lab",
    like: "A car maker crashes its own cars before customers do.",
    real: "UVAS attacks its own patterns and shows the score. Most patterns fall once a thief sees two passwords, which is exactly why passkeys are here.",
    term: "Adversarial testing",
  },
] as const;

function FollowOneLogin() {
  const now = useNow();
  const [step, setStep] = useState(0);
  const frame = now && compiled.ok ? renderFrame(compiled.recipe, now) : null;
  if (!now || !frame) return <div className="min-h-72 rounded-2xl border border-slate-800 bg-[#0b1121]" />;

  const minute = now.getUTCMinutes();
  const day = String(now.getUTCDate()).padStart(2, "0");
  const changing = <span className="text-sky-300">{frame.suffix}</span>;
  const steps = [
    {
      title: "You work it out",
      show: (
        <>
          <span>{SECRET}</span>
          {changing}
        </>
      ),
      text: `Your rule is: secret, then minutes plus 23, then the day. It is ${minute} minutes past, on day ${day}. So you type ${minute + 23} and then ${day} after your secret.`,
    },
    {
      title: "UVAS works out the same part",
      show: changing,
      text: "UVAS knows your rule and the time, so it can work out the changing part by itself. It does not know your secret.",
    },
    {
      title: "It cuts that part off",
      show: (
        <>
          <span>{SECRET}</span>
          <span className="text-slate-500 line-through">{frame.suffix}</span>
        </>
      ),
      text: "The end of what you typed matches, so UVAS removes it. Whatever is left should be your secret.",
    },
    {
      title: "It scrambles what is left",
      show: <span className="text-emerald-300">{SECRET} → scrambled → same as stored</span>,
      text: "UVAS scrambles the rest and compares it with the scrambled copy it saved when you signed up. They match.",
    },
    {
      title: "It tears the ticket",
      show: <span className="text-slate-500 line-through">{frame.suffix}</span>,
      text: "This changing part is now used up. The same password won't open the account again, even in the same minute.",
    },
    {
      title: "It asks for your passkey",
      show: <span className="text-emerald-300">You&apos;re in</span>,
      text: "If you added a passkey, your device now confirms with a fingerprint, face or PIN. Only then does the door open.",
    },
  ];
  const current = steps[step]!;

  return (
    <section aria-label="Follow one sign-in" className="rounded-2xl border border-slate-800 bg-[#0b1121] p-5 sm:p-7">
      <p className="text-sm text-slate-400">
        Follow one sign-in, step {step + 1} of {steps.length}
      </p>
      <h2 className="mt-1 text-xl font-bold text-white">{current.title}</h2>
      <p className="my-6 flex min-h-20 items-center break-all rounded-xl bg-black/40 px-4 py-4 font-mono text-lg font-semibold text-slate-100 sm:text-2xl">
        <span>{current.show}</span>
      </p>
      <p className="min-h-20 max-w-2xl leading-relaxed text-slate-300">{current.text}</p>
      <div className="mt-4 flex gap-3">
        <Button tone="quiet" disabled={step === 0} onClick={() => setStep(step - 1)}>
          Back
        </Button>
        <Button onClick={() => setStep((step + 1) % steps.length)}>{step === steps.length - 1 ? "Start again" : "Next"}</Button>
      </div>
    </section>
  );
}

export default function LearnPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-10 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-3xl font-bold text-white">How it works, in everyday words</h1>
          <p className="mt-3 max-w-2xl leading-relaxed text-slate-300">
            You don&apos;t need to know any security to follow this. The example uses the real time (UTC) and the same code that checks real sign-ins.
          </p>
        </div>
        <FollowOneLogin />
        <div className="divide-y divide-slate-800 border-y border-slate-800">
          {IDEAS.map((idea) => (
            <article key={idea.title} className="grid gap-4 py-7 md:grid-cols-2 md:gap-10">
              <div>
                <h2 className="text-lg font-bold text-white">{idea.title}</h2>
                <p className="mt-2 leading-relaxed text-slate-200">{idea.like}</p>
              </div>
              <div className="md:pt-9">
                <p className="text-sm leading-relaxed text-slate-400">{idea.real}</p>
                <p className="mt-3 text-xs text-slate-400">
                  Technical name: <span className="font-medium text-sky-300">{idea.term}</span>
                </p>
              </div>
            </article>
          ))}
        </div>
        <p className="text-slate-300">
          Ready to try it?{" "}
          <Link href="/signup" className="text-sky-300 underline underline-offset-4">
            Create an account
          </Link>{" "}
          or{" "}
          <Link href="/lab" className="text-sky-300 underline underline-offset-4">
            attack a pattern
          </Link>
          .
        </p>
      </div>
    </AppShell>
  );
}
