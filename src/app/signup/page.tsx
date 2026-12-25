"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { emptyDraft, PatternForm } from "@/components/auth/PatternForm";
import { Button, Card, Field, Notice } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import { api, errorMessage } from "@/lib/api-client";
import { takeReturn } from "@/lib/return-to";

export default function SignUpPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("POST", "signup", { username, displayName, ...draft });
      router.push(takeReturn());
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <form onSubmit={submit} className="mx-auto max-w-2xl space-y-5 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Create your account</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            Your password has a part that stays the same and a part you work out from the clock, so it is different every minute.
          </p>
        </div>
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required maxLength={80} autoComplete="name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            <Field
              label="Username"
              required
              minLength={3}
              maxLength={40}
              autoComplete="username"
              autoCapitalize="none"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
        </Card>
        <Card title="Your variable password">
          <PatternForm draft={draft} onChange={setDraft} />
        </Card>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={busy}>
            {busy ? "Creating account…" : "Create account"}
          </Button>
          <p className="text-sm text-slate-400">
            Have an account?{" "}
            <Link href="/login" className="text-sky-300 underline underline-offset-4">
              Sign in
            </Link>
          </p>
        </div>
      </form>
    </AppShell>
  );
}
