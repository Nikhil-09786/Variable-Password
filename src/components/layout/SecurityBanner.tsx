import { ShieldCheck, LockKeyhole } from "lucide-react";

interface SecurityBannerProps {
  compact?: boolean;
}

export function SecurityBanner({ compact = false }: SecurityBannerProps) {
  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-950/25 px-3.5 py-2 text-xs text-emerald-200">
        <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
        <span>
          <strong>Simulation &amp; Personalization Layer:</strong> Patterns run in a restricted AST sandbox (no{" "}
          <code className="font-mono text-emerald-300">eval</code>, no production keys). Real authentication uses WebAuthn passkeys (Phase 3).
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-r from-slate-900/90 via-slate-900/80 to-indigo-950/60 p-4 shadow-lg shadow-slate-950/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/10 text-sky-300">
            <LockKeyhole className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-100">
              Cryptographic Security Boundary Active
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              Variable patterns are deterministic personalization experiences — never standalone secrets.
              This simulator never accesses private keys or generates production login signatures, and executes only a
              restricted, depth-bounded AST (never arbitrary JS or Python).
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          AST Sandbox Verified
        </span>
      </div>
    </div>
  );
}
