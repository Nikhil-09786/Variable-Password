import Link from "next/link";
import {
  ArrowRight,
  Blocks,
  Cpu,
  FlaskConical,
  FolderKanban,
  GitBranch,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SecurityBanner } from "@/components/layout/SecurityBanner";

const CORE_PILLARS = [
  {
    icon: Blocks,
    title: "Visual Pattern Studio",
    desc: "Drag-and-drop time, date, and contextual variables with customizable formats and zero-preserving transformations.",
  },
  {
    icon: GitBranch,
    title: "Conditional Logic Engine",
    desc: "Build IF / ELSE IF / ELSE rules with AND, OR, NOT, parity, and nested branches inside a bounded AST.",
  },
  {
    icon: FlaskConical,
    title: "Real-Time Simulator",
    desc: "Inspect variable snapshots, step-by-step transforms, and triggered branches across custom dates and time zones.",
  },
  {
    icon: KeyRound,
    title: "Cryptographic Foundation",
    desc: "Patterns personalize the interaction layer; real identity verification uses WebAuthn passkeys and single-use challenges.",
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
                Phase 1 Active · Pattern Studio &amp; Evaluation Engine
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-white sm:text-5xl leading-[1.12]">
                Programmable Variable Patterns.{" "}
                <span className="bg-gradient-to-r from-sky-300 via-indigo-300 to-emerald-300 bg-clip-text text-transparent">
                  Cryptographic Identity.
                </span>
              </h1>

              <p className="max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                UVAS replaces static, forgotten passwords with dynamic variable-driven pattern
                experiences backed by WebAuthn passkey security. Design your own rules using time,
                date, transformations, and conditional logic — safely evaluated in a restricted AST
                engine.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/studio"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
                >
                  Launch Pattern Studio
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/simulator"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/80 px-5 py-3 text-sm font-semibold text-slate-100 transition hover:border-sky-400/60 hover:text-sky-200"
                >
                  <FlaskConical className="h-4 w-4 text-sky-400" />
                  Open Simulator
                </Link>
                <Link
                  href="/patterns"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
                >
                  <FolderKanban className="h-4 w-4 text-indigo-400" />
                  My Patterns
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
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-lg border border-emerald-400/40 bg-[#0b1328] px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 shadow">
                  OUTPUT = 163001122026
                </span>
                <span className="absolute left-0 top-1/2 -translate-x-3 -translate-y-1/2 rounded-lg border border-indigo-400/40 bg-[#0b1328] px-2 py-1 font-mono text-[10px] text-indigo-200 shadow">
                  REVERSE(DATE)
                </span>
                <span className="absolute right-0 top-1/2 translate-x-3 -translate-y-1/2 rounded-lg border border-amber-400/40 bg-[#0b1328] px-2 py-1 font-mono text-[10px] text-amber-200 shadow">
                  IF DAY = FRI
                </span>

                <div className="relative z-10 flex flex-col items-center text-center px-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
                    <Lock className="h-6 w-6" />
                  </div>
                  <p className="mt-2.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
                    AST Engine + Passkey
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Zero eval() · Leading-zero safe
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <SecurityBanner />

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
              Security Architecture Principle
            </span>
            <h2 className="text-xl font-bold text-white">
              Why Patterns Alone Are Never Credentials
            </h2>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              Anyone who knows the current date, time, and your public pattern formula could
              recompute a date-based string. That is why UVAS separates{" "}
              <strong className="text-sky-200">Manual Pattern Personalization</strong> from{" "}
              <strong className="text-emerald-300">WebAuthn Cryptographic Verification</strong>.
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-sky-200">
                <Cpu className="h-4 w-4" />
                Pattern Layer (Phase 1)
              </p>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Customizable variables, formatting, string/math transforms, conditional rules, and
                versioned AST storage.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <KeyRound className="h-4 w-4" />
                Security Layer (Phases 2–4)
              </p>
              <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                Supabase RLS persistence, device-held passkey private keys, single-use server
                challenges, and OIDC PKCE.
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
