"use client";

import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";

export const inputClass =
  "w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30";

export function Card({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-4 rounded-2xl border border-slate-800/90 bg-[#0b1121]/95 p-5 sm:p-6">
      {title && (
        <div>
          <h2 className="text-base font-bold text-white">{title}</h2>
          {note && <p className="mt-1 text-sm leading-relaxed text-slate-400">{note}</p>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      <input {...input} className={`${inputClass} ${input.className ?? ""}`} />
      {hint && <span className="block text-xs leading-relaxed text-slate-400">{hint}</span>}
    </label>
  );
}

const TONES = {
  primary: "bg-sky-500 text-slate-950 hover:bg-sky-400",
  quiet: "border border-slate-700 bg-slate-900/80 text-slate-100 hover:border-sky-400/60",
  danger: "border border-rose-500/40 bg-rose-500/10 text-rose-200 hover:bg-rose-500/20",
};

export function Button({ tone = "primary", ...props }: { tone?: keyof typeof TONES } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${TONES[tone]} ${props.className ?? ""}`}
    />
  );
}

export function Notice({ tone, children }: { tone: "error" | "warning" | "success"; children: ReactNode }) {
  const style = {
    error: "border-rose-500/40 bg-rose-950/40 text-rose-200",
    warning: "border-amber-500/40 bg-amber-950/30 text-amber-200",
    success: "border-emerald-500/40 bg-emerald-950/30 text-emerald-200",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${style}`}>
      {children}
    </div>
  );
}

/** Current time, updated every second. Null on the server and first render. */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}
