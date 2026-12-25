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
          <code className="font-mono text-emerald-300">eval</code>, no production keys). Sign-in adds a secret part and a passkey.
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
              A pattern alone is not a secret
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-300">
              Date and time patterns are predictable, so on their own they are not secrets. To sign in, a pattern
              must also contain your secret part (USER_CONSTANT), and a passkey adds a second lock. Patterns run in a
              restricted language, never as JavaScript.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
