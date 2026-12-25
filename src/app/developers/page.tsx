"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useProtectedChange } from "@/components/auth/ConfirmIdentity";
import { Button, Card, Field, inputClass, Notice } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import { api, ApiError, errorMessage } from "@/lib/api-client";

interface App {
  id: string;
  name: string;
  clientId: string;
  redirectUris: string[];
}

const example = (origin: string, clientId: string, redirect: string) => `import * as client from "openid-client";

const uvas = await client.discovery(
  new URL("${origin}"), "${clientId}", undefined, client.None()
);
const verifier = client.randomPKCECodeVerifier();
const state = client.randomState();

// 1. Send the visitor to UVAS
const url = client.buildAuthorizationUrl(uvas, {
  redirect_uri: "${redirect}",
  scope: "openid profile",
  code_challenge: await client.calculatePKCECodeChallenge(verifier),
  code_challenge_method: "S256",
  state,
});

// 2. When they come back
const tokens = await client.authorizationCodeGrant(uvas, currentUrl, {
  pkceCodeVerifier: verifier,
  expectedState: state,
});
console.log(tokens.claims());`;

export default function DevelopersPage() {
  const [apps, setApps] = useState<App[] | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [hasPasskey, setHasPasskey] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [name, setName] = useState("");
  const [redirects, setRedirects] = useState("");
  const [origin, setOrigin] = useState("");

  const load = useCallback(async () => {
    setOrigin(window.location.origin);
    try {
      const [{ apps }, account] = await Promise.all([
        api<{ apps: App[] }>("GET", "apps"),
        api<{ devices: unknown[] }>("GET", "account"),
      ]);
      setApps(apps);
      setHasPasskey(account.devices.length > 0);
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "signed_out") setSignedOut(true);
      else setLoadError(errorMessage(cause));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const { change, busy, error, dialog } = useProtectedChange(hasPasskey, load);

  const register = (event: FormEvent) => {
    event.preventDefault();
    void change(async () => {
      await api("POST", "apps", { name, redirectUris: redirects.split("\n").map((line) => line.trim()).filter(Boolean) });
      setName("");
      setRedirects("");
    });
  };
  const sample = apps?.[0];

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Add &ldquo;Sign in with UVAS&rdquo; to your site</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            UVAS speaks OpenID Connect, the standard behind &ldquo;Sign in with Google&rdquo;, so any OpenID Connect library can use it. Try the{" "}
            <Link href="/demo" className="text-sky-300 underline underline-offset-4">
              demo app
            </Link>{" "}
            first.
          </p>
        </div>
        {(error || loadError) && <Notice tone="error">{error || loadError}</Notice>}

        {signedOut ? (
          <Card>
            <p className="text-sm text-slate-300">
              <Link href="/login" className="text-sky-300 underline underline-offset-4">
                Sign in
              </Link>{" "}
              to register an app.
            </p>
          </Card>
        ) : (
          <>
            {apps?.map((app) => (
              <Card key={app.id} title={app.name}>
                <dl className="space-y-2 text-sm">
                  <div>
                    <dt className="text-slate-400">Client ID</dt>
                    <dd className="break-all font-mono text-slate-100">{app.clientId}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Return addresses</dt>
                    {app.redirectUris.map((uri) => (
                      <dd key={uri} className="break-all font-mono text-slate-100">
                        {uri}
                      </dd>
                    ))}
                  </div>
                </dl>
                <Button
                  tone="danger"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Delete "${app.name}"? People won't be able to sign in to it with UVAS.`)) {
                      void change(async () => void (await api("POST", "apps/delete", { id: app.id })));
                    }
                  }}
                >
                  Delete
                </Button>
              </Card>
            ))}
            <Card title="Register an app">
              <form onSubmit={register} className="space-y-4">
                <Field label="App name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
                <label className="block space-y-1.5">
                  <span className="text-sm font-medium text-slate-200">Return addresses, one per line</span>
                  <textarea
                    required
                    rows={2}
                    value={redirects}
                    onChange={(e) => setRedirects(e.target.value)}
                    placeholder="https://example.com/callback"
                    spellCheck={false}
                    className={`${inputClass} font-mono text-xs`}
                  />
                  <span className="block text-xs text-slate-400">UVAS only sends people to these exact addresses.</span>
                </label>
                <Button type="submit" disabled={busy}>
                  Register
                </Button>
              </form>
            </Card>
          </>
        )}

        <Card title="Example" note="Uses the openid-client library for Node.js.">
          <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-black/40 p-4 font-mono text-xs leading-relaxed text-slate-200">
            {example(origin || "https://your-uvas-address", sample?.clientId ?? "YOUR_CLIENT_ID", sample?.redirectUris[0] ?? "https://example.com/callback")}
          </pre>
        </Card>
      </div>
      {dialog}
    </AppShell>
  );
}
