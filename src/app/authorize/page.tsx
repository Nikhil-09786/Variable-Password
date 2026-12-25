"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Button, Card, Notice } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import { api, errorMessage } from "@/lib/api-client";
import { rememberReturn } from "@/lib/return-to";

type Answer =
  | { status: "sign_in" }
  | { status: "consent"; app: string; host: string; scopes: string[]; username: string }
  | { status: "redirect"; url: string };

export default function AuthorizePage() {
  const router = useRouter();
  const [request, setRequest] = useState<Extract<Answer, { status: "consent" }> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const send = useCallback(
    async (decision: "ask" | "allow" | "deny") => {
      setBusy(true);
      try {
        const params = Object.fromEntries(new URLSearchParams(window.location.search));
        const answer = await api<Answer>("POST", "oauth/authorize", { params, decision });
        if (answer.status === "redirect") return window.location.replace(answer.url);
        if (answer.status === "sign_in") {
          rememberReturn(`/authorize${window.location.search}`);
          return router.replace("/login");
        }
        setRequest(answer);
      } catch (cause) {
        setError(errorMessage(cause));
      }
      setBusy(false);
    },
    [router]
  );
  useEffect(() => void send("ask"), [send]);

  return (
    <AppShell>
      <div className="mx-auto max-w-md space-y-5 px-4 py-10 sm:px-6">
        {error && <Notice tone="error">{error}</Notice>}
        {!error && !request && <p className="text-sm text-slate-400">Checking the request…</p>}
        {request && (
          <>
            <h1 className="text-2xl font-bold text-white">Sign in to {request.app}?</h1>
            <Card>
              <p className="text-sm text-slate-300">
                You are signed in as <strong className="text-white">{request.username}</strong>. You will go to{" "}
                <strong className="break-words text-white">{request.host}</strong>.
              </p>
              <div className="text-sm text-slate-300">
                <p className="font-medium text-slate-200">It will receive</p>
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  <li>An id made only for this app</li>
                  {request.scopes.includes("profile") && <li>Your name and username</li>}
                  <li>How you signed in, such as with a passkey</li>
                </ul>
                <p className="mt-3 text-slate-400">It will never see your password, pattern or passkey.</p>
              </div>
              <div className="flex gap-3">
                <Button disabled={busy} onClick={() => send("allow")}>
                  Continue
                </Button>
                <Button tone="quiet" disabled={busy} onClick={() => send("deny")}>
                  Cancel
                </Button>
              </div>
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
