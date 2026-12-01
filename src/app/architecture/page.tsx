import { CheckCircle2, Clock, Database, KeyRound, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SecurityBanner } from "@/components/layout/SecurityBanner";

const PHASES = [
  {
    phase: "Phase 1",
    title: "Pattern Studio, Evaluation Engine & Simulator",
    status: "implemented",
    items: [
      "Categorized Variable Library (Time, Date, Advanced)",
      "Zero-preserving Formatters & String/Math/Formatting Transformations",
      "Depth-bounded Conditional Logic (IF / ELSE IF / ELSE, AND / OR / NOT)",
      "Drag-and-Drop Canvas + Restricted DSL Parser (zero eval)",
      "Pattern Simulator with Step Trace & Version History",
    ],
  },
  {
    phase: "Phase 2",
    title: "User Platform & Supabase PostgreSQL Persistence",
    status: "schema_ready",
    items: [
      "12-table PostgreSQL schema with Row Level Security (0001_initial_schema.sql)",
      "User Registration, Login, Profile & Settings pages",
      "Cloud Pattern sync across devices",
    ],
  },
  {
    phase: "Phase 3",
    title: "Authentication Engine & WebAuthn / Passkeys",
    status: "planned",
    items: [
      "FIDO2 / WebAuthn registration & public-key storage only",
      "Single-use expiring cryptographic challenges & RP/origin checks",
      "Device Management & instant revocation",
    ],
  },
  {
    phase: "Phase 4",
    title: "Hybrid Experience & Account Recovery",
    status: "planned",
    items: [
      "Manual Pattern UX backed by Passkey authorization",
      "Automatic biometric / device PIN passkey flow",
      "Hashed recovery codes & security audit logs",
    ],
  },
  {
    phase: "Phase 5",
    title: "Universal Developer Platform & OpenID Connect",
    status: "planned",
    items: [
      "Developer Portal & OAuth 2.0 Authorization Code + PKCE",
      "OpenID Connect IdP discovery & signed ID tokens",
      "TypeScript, React, Next.js & Node.js SDKs",
    ],
  },
  {
    phase: "Phase 6",
    title: "Security Audit, Rate Limiting & Production Hardening",
    status: "planned",
    items: [
      "API rate limiting, CSRF protection & security headers",
      "Automated penetration & load testing",
      "Production Vercel deployment & monitoring",
    ],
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
              Database Schema &amp; Row Level Security Blueprint
            </h1>
          </div>
          <p className="text-xs leading-relaxed text-slate-300">
            The initial migration at{" "}
            <code className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-sky-300">
              supabase/migrations/0001_initial_schema.sql
            </code>{" "}
            defines all 12 core tables with PostgreSQL Row Level Security (RLS). Private passkey
            credentials never leave user devices —{" "}
            <code className="font-mono text-emerald-300">registered_devices</code> stores only
            COSE public keys and signature counters.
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
              Incremental 6-Phase Build Roadmap
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {PHASES.map((p) => (
              <div
                key={p.phase}
                className={`rounded-2xl border p-5 space-y-3 ${
                  p.status === "implemented"
                    ? "border-emerald-500/35 bg-emerald-950/15"
                    : p.status === "schema_ready"
                    ? "border-sky-500/30 bg-sky-950/15"
                    : "border-slate-800/90 bg-[#0b1121]/90"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold uppercase text-sky-300">
                    {p.phase}
                  </span>
                  {p.status === "implemented" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" /> Implemented &amp; Tested
                    </span>
                  ) : p.status === "schema_ready" ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                      <Database className="h-3 w-3" /> SQL Migration Ready
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-400">
                      <Clock className="h-3 w-3" /> Upcoming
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
