import Link from "next/link";
import {
  ArrowRight,
  Blocks,
  Cpu,
  FlaskConical,
  GitBranch,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

const CORE_PILLARS = [
  {
    icon: Blocks,
    title: "Visual Pattern Studio",
    desc: "Build your rule by dragging time and date blocks, then reverse, add or reformat them.",
  },
  {
    icon: GitBranch,
    title: "Rules that switch",
    desc: "Use IF, AND, OR and NOT to follow one rule on Fridays or even dates and another on the rest.",
  },
  {
    icon: FlaskConical,
    title: "Attack Lab",
    desc: "See how often a simulated thief gets in after watching one login. Weak patterns show their weakness.",
  },
  {
    icon: KeyRound,
    title: "Passkeys and recovery",
    desc: "Fingerprint, face or PIN as the second lock, one-time recovery codes, and a log of every security event.",
  },
] as const;

export default function HomePage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-6 lg:py-14">
        {/* Hero Section with Orbital Security Visual */}
        <section className="relative overflow-hidden rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#0b1224] via-[#090e1c] to-[#0f172f] p-6 shadow-2xl sm:p-10">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-medium text-sky-300">
                <Sparkles className="h-3.5 w-3.5" />
                One secret. A different password every minute.
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl leading-[1.12]">
                A password that expires{" "}
                <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-emerald-300 bg-clip-text text-transparent">
                  while they copy it.
                </span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Keep one secret part constant and work out the rest from the clock, using a rule only
                you chose. Each code works once and dies within two minutes. Add a passkey, and even a
                correct code is not enough to get in.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/signup"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
                >
                  Create an account
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/lab"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-sky-400/60 hover:text-sky-200"
                >
                  <FlaskConical className="h-4 w-4 text-sky-400" />
                  Attack a pattern
                </Link>
                <Link
                  href="/learn"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                >
                  <Blocks className="h-4 w-4 text-indigo-400" />
                  How it works
                </Link>
              </div>
            </div>

            {/* Orbital Telemetry Visual */}
            <div className="flex items-center justify-center lg:col-span-5">
              <div className="relative flex h-72 w-72 items-center justify-center sm:h-80 sm:w-80">
                <div className="orbit-ring absolute inset-0 rounded-full border border-dashed border-sky-500/30" />
                <div className="absolute inset-6 rounded-full border border-indigo-400/25 bg-indigo-950/15" />
                <div className="absolute inset-14 rounded-full border border-emerald-400/25 bg-slate-950/70 backdrop-blur" />

                {/* Orbital Variable Nodes */}
                <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-lg border border-sky-400/40 bg-[#0b1328] px-2.5 py-1 font-mono text-[11px] font-semibold text-sky-300 shadow">
                  TIME = 1630
                </span>
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-emerald-400/40 bg-[#0b1328] px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 shadow">
                  T·lamp-river-goat·0361·01
                </span>
                <span className="absolute left-0 top-1/2 -translate-x-3 -translate-y-1/2 rounded-lg border border-indigo-400/40 bg-[#0b1328] px-2 py-1 font-mono text-[10px] text-indigo-200 shadow">
                  REVERSE(TIME)
                </span>
                <span className="absolute right-0 top-1/2 translate-x-3 -translate-y-1/2 rounded-lg border border-amber-400/40 bg-[#0b1328] px-2 py-1 font-mono text-[10px] text-amber-200 shadow">
                  DATE = 01
                </span>

                <div className="relative z-10 flex flex-col items-center text-center px-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                    <Lock className="h-6 w-6" />
                  </div>
                  <p className="mt-2.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Your password
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Tue 1 Dec, 16:30
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Grid */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {CORE_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/90 p-5 transition hover:border-sky-500/35"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-sky-500/25 bg-sky-500/10 text-sky-300">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-sm font-semibold text-slate-100">{pillar.title}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{pillar.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Hybrid Auth Clarification */}
        <section className="grid gap-6 rounded-3xl border border-slate-800/80 bg-[#0a1020] p-6 lg:grid-cols-2 sm:p-8">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              How the check works
            </span>
            <h2 className="text-xl font-bold text-white">
              The server never stores your secret
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              The server knows your rule, so it can work out the changing parts for this minute and
              strip them from what you typed. What is left should be your secret, which it compares with a{" "}
              <strong className="text-sky-200">slow, salted hash</strong>. The changing part is then marked as{" "}
              <strong className="text-emerald-300">used</strong>, so the same code can&apos;t open the account again.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-sky-200">
                <Cpu className="h-4 w-4" />
                What a pattern gives you
              </p>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                A copied code expires. It doesn&apos;t stop someone clever who studies your rule, and the
                Attack Lab shows how often that works.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <KeyRound className="h-4 w-4" />
                What the passkey adds
              </p>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                A key that never leaves your device and only answers to the real site, so fake login
                pages get nothing they can use.
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
