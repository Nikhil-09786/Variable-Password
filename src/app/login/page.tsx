"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { KeyRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Field, Notice, useNow } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import { api, ApiError, errorMessage } from "@/lib/api-client";
import { takeReturn } from "@/lib/return-to";

type Step = "code" | "passkey" | "recovery";

/** Asks the server for a challenge, lets the device sign it, and sends it back. */
async function passkeyRoundTrip(route: string) {
  const optionsJSON = await api<Parameters<typeof startAuthentication>[0]["optionsJSON"]>("POST", `${route}/options`, {});
  await api("POST", route, { response: await startAuthentication({ optionsJSON }) });
}

export default function LoginPage() {
  const router = useRouter();
  const now = useNow();
  const [step, setStep] = useState<Step>("code");
  const [username, setUsername] = useState("");
  const [code, setCode] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(work: () => Promise<boolean | void>) {
    setBusy(true);
    setError("");
    try {
      if ((await work()) !== false) router.push(takeReturn());
      else setBusy(false);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "start_again") setStep("code");
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  const submitCode = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      const { status } = await api<{ status: string }>("POST", "login", { username, code });
      setCode("");
      if (status !== "passkey_required") return;
      setStep("passkey");
      return false;
    });
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-md space-y-5 px-4 py-10 sm:px-6">
        <h1 className="text-2xl font-bold text-white">Sign in</h1>

        {step === "code" && (
          <>
            <Card>
              <form onSubmit={submitCode} className="space-y-4">
                <Field label="Username" required autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
                <Field
                  label="Variable password for this minute"
                  required
                  type="password"
                  autoComplete="off"
                  className="font-mono"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  hint={
                    now &&
                    `This device says ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}, ${now.toLocaleDateString("en-GB", { weekday: "long", day: "2-digit", month: "long" })}.`
                  }
                />
                <Button type="submit" disabled={busy} className="w-full">
                  {busy ? "Checking…" : "Sign in"}
                </Button>
              </form>
            </Card>
            <Button tone="quiet" className="w-full" disabled={busy} onClick={() => run(() => passkeyRoundTrip("login/passkey"))}>
              <KeyRound className="h-4 w-4" />
              Use only a passkey
            </Button>
          </>
        )}

        {step === "passkey" && (
          <Card title="Now your passkey" note="Your variable password is right. Confirm with your fingerprint, face or device PIN.">
            <Button className="w-full" disabled={busy} onClick={() => run(() => passkeyRoundTrip("login/second-factor"))}>
              <KeyRound className="h-4 w-4" />
              {busy ? "Waiting for your device…" : "Continue with passkey"}
            </Button>
            <button type="button" onClick={() => setStep("recovery")} className="text-sm text-sky-300 underline underline-offset-4">
              Lost your device? Use a recovery code
            </button>
          </Card>
        )}

        {step === "recovery" && (
          <Card title="Use a recovery code" note="Each code works once.">
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                void run(async () => void (await api("POST", "login/recovery", { code: recoveryCode })));
              }}
            >
              <Field label="Recovery code" required autoComplete="off" className="font-mono" placeholder="XXXX-XXXX-XXXX-XXXX" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} />
              <div className="flex gap-3">
                <Button type="submit" disabled={busy}>
                  Sign in
                </Button>
                <Button tone="quiet" onClick={() => setStep("passkey")}>
                  Back
                </Button>
              </div>
            </form>
          </Card>
        )}

        {error && <Notice tone="error">{error}</Notice>}
        <p className="text-sm text-slate-400">
          New here?{" "}
          <Link href="/signup" className="text-sky-300 underline underline-offset-4">
            Create an account
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
