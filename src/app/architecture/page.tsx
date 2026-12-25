import { CheckCircle2, Clock, Database, KeyRound, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SecurityBanner } from "@/components/layout/SecurityBanner";

const PHASES = [
  {
    phase: "Phase 1",
    title: "Pattern Studio, engine and simulator",
    status: "implemented",
    items: [
      "Date and time variables with formats and transformations",
      "IF / ELSE rules with AND, OR and NOT",
      "A restricted pattern language that never runs JavaScript",
      "Simulator with step-by-step trace, and version history",
    ],
  },
  {
    phase: "Phase 2",
    title: "Variable-password login",
    status: "implemented",
    items: [
      "Accounts on PostgreSQL",
      "Secret part checked against a peppered scrypt hash",
      "Each code works once, within a minute either side",
      "Attack Lab that measures how strong a pattern is",
    ],
  },
  {
    phase: "Phase 3",
    title: "Passkeys and devices",
    status: "implemented",
    items: [
      "Passkey as a second step, or on its own",
      "Single-use challenges tied to this site's address",
      "Rename and remove passkeys; warning if one looks copied",
    ],
  },
  {
    phase: "Phase 4",
    title: "Recovery and account safety",
    status: "implemented",
    items: [
      "Ten one-time recovery codes",
      "Attempt limits per account and per network address",
      "Fresh proof before security changes",
      "Session control and an append-only security log",
    ],
  },
  {
    phase: "Phase 5",
    title: "Sign in to other apps",
    status: "implemented",
    items: [
      "OpenID Connect provider with PKCE",
      "A different user id for each app",
      "Demo app, consent page and developer page",
    ],
  },
  {
    phase: "Phase 6",
    title: "Independent review",
    status: "planned",
    items: ["Outside security review", "Load testing and monitoring", "Pattern sync between devices"],
  },
] as const;

const SCHEMA_TABLES = [
  "profiles",
  "patterns",
  "pattern_versions",
  "pattern_variables",
  "pattern_rules",
  "registered_devices",
  "applications",
  "authentication_challenges",
  "authentication_sessions",
  "connected_apps",
  "recovery_methods",
  "audit_logs",
  "login_credentials",
  "used_code_frames",
  "login_tickets",
  "auth_throttle",
  "signing_keys",
  "authorization_codes",
  "access_tokens",
] as const;

export default function ArchitecturePage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <SecurityBanner />

        <section className="rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-sky-400" />
            <h1 className="text-lg font-bold text-white">
              What the database holds
            </h1>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            Your secret, recovery codes and session tokens are stored only as hashes, and full codes are not
            stored at all. For passkeys it keeps the public key, because the private key never leaves your device. Every table has row level security on,
            so only the UVAS server can read it. The four studio pattern tables exist but are not used yet.
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {SCHEMA_TABLES.map((tbl) => (
              <div
                key={tbl}
                className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 font-mono text-xs text-sky-200"
              >
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{tbl}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-indigo-400" />
            <h2 className="text-base font-bold text-white">
              What is built and what is next
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {PHASES.map((p) => (
              <div
                key={p.phase}
                className={`rounded-2xl border p-5 space-y-3 ${
                  p.status === "implemented"
                    ? "border-emerald-500/35 bg-emerald-950/15"
                    : "border-slate-800/90 bg-[#0b1121]/90"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase text-sky-300">
                    {p.phase}
                  </span>
                  {p.status === "implemented" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Built
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-400">
                      <Clock className="h-3 w-3" /> Planned
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-semibold text-slate-100">{p.title}</h3>

                <ul className="space-y-1.5 text-xs text-slate-400">
                  {p.items.map((item) => (
                    <li key={item} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
