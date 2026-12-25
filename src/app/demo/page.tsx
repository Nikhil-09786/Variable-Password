"use client";

import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

/**
 * A pretend job site, to show "Sign in with UVAS" from the other side. It uses
 * only the public OpenID Connect endpoints, exactly like a separate website would.
 */
const CLIENT_ID = "uvas-demo";
const STORE = "maple_login";
const METHOD_NAMES: Record<string, string> = {
  pwd: "password",
  pop: "a key on the device",
  user: "device unlock",
  mfa: "more than one proof",
  otp: "one-time code",
};

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const random = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

async function startLogin() {
  const saved = { verifier: random(), state: random(), nonce: random() };
  sessionStorage.setItem(STORE, JSON.stringify(saved));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(saved.verifier));
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: `${window.location.origin}/demo`,
    response_type: "code",
    scope: "openid profile",
    state: saved.state,
    nonce: saved.nonce,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: "S256",
  });
  window.location.assign(`/authorize?${query}`);
}

async function finishLogin(query: URLSearchParams): Promise<JWTPayload> {
  const { origin } = window.location;
  const saved = JSON.parse(sessionStorage.getItem(STORE) ?? "null");
  sessionStorage.removeItem(STORE);
  if (!saved || query.get("state") !== saved.state || query.get("iss") !== origin) {
    throw new Error("This sign-in didn't start here. Please try again.");
  }
  if (query.get("error")) throw new Error("Sign-in was cancelled.");

  const response = await fetch("/api/v1/oauth/token", {
    method: "POST",
    credentials: "omit",
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: CLIENT_ID,
      redirect_uri: `${origin}/demo`,
      code: query.get("code") ?? "",
      code_verifier: saved.verifier,
    }),
  });
  if (!response.ok) throw new Error("Sign-in failed. Please try again.");
  const { id_token } = await response.json();
  const keys = createRemoteJWKSet(new URL("/api/v1/oauth/jwks", origin));
  const { payload } = await jwtVerify(id_token, keys, { issuer: origin, audience: CLIENT_ID });
  if (payload.nonce !== saved.nonce) throw new Error("This sign-in was meant for another visit.");
  return payload;
}

export default function DemoPage() {
  const [user, setUser] = useState<JWTPayload | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (started.current || !query.has("state")) return;
    started.current = true;
    window.history.replaceState(null, "", "/demo");
    setBusy(true);
    finishLogin(query)
      .then(setUser, (cause: Error) => setError(cause.message))
      .finally(() => setBusy(false));
  }, []);

  const methods = Array.isArray(user?.amr) ? user.amr : [];
  const strong = methods.includes("mfa");

  return (
    <div className="min-h-screen bg-[#fbf7f0] text-stone-900">
      <p className="bg-stone-900 px-4 py-2.5 text-center text-sm text-stone-100">
        This is a pretend company, made to show &ldquo;Sign in with UVAS&rdquo;.{" "}
        <Link href="/" className="font-medium underline underline-offset-4">
          Back to UVAS
        </Link>
      </p>
      <main className="mx-auto max-w-2xl px-5 py-12 sm:py-16">
        <p className="font-serif text-lg font-semibold text-orange-800">Maple Careers</p>

        {!user && (
          <>
            <h1 className="mt-6 font-serif text-4xl font-semibold leading-tight sm:text-5xl">Apply without making another password.</h1>
            <p className="mt-4 max-w-lg leading-relaxed text-stone-700">
              Maple never sees how you log in. UVAS checks who you are and hands Maple a signed note, the way a hotel trusts your passport.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() => void startLogin()}
              className="mt-8 rounded-lg bg-stone-900 px-6 py-3.5 font-semibold text-white hover:bg-stone-700 disabled:opacity-60"
            >
              {busy ? "Checking…" : "Sign in with UVAS"}
            </button>
          </>
        )}

        {error && (
          <p role="alert" className="mt-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-red-900">
            {error}
          </p>
        )}

        {user && (
          <>
            <h1 className="mt-6 font-serif text-4xl font-semibold">Welcome, {String(user.name)}</h1>
            <p className={`mt-5 rounded-lg px-4 py-3 ${strong ? "bg-emerald-100 text-emerald-950" : "bg-amber-100 text-amber-950"}`}>
              {strong
                ? "You signed in with a passkey, so Maple can trust this for important steps like submitting documents."
                : "You signed in with a password only. A real employer could ask for a passkey before you submit documents."}
            </p>
            <h2 className="mt-10 text-lg font-semibold">Everything Maple received</h2>
            <dl className="mt-3 divide-y divide-stone-300 border-y border-stone-300 text-sm">
              {[
                ["Name", String(user.name)],
                ["Username", String(user.preferred_username)],
                ["Id for this site only", String(user.sub)],
                ["Signed in with", `${methods.map((method) => METHOD_NAMES[method] ?? method).join(", ")} (${methods.join(", ")})`],
                ["Signed by", String(user.iss)],
              ].map(([label, value]) => (
                <div key={label} className="grid gap-1 py-3 sm:grid-cols-[11rem_1fr]">
                  <dt className="text-stone-600">{label}</dt>
                  <dd className="break-all font-mono">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm text-stone-600">No password, no pattern, no passkey. The signature was checked in your browser before showing this.</p>
            <button type="button" onClick={() => setUser(null)} className="mt-8 rounded-lg border border-stone-400 px-5 py-2.5 font-medium hover:bg-stone-200">
              Leave Maple
            </button>
          </>
        )}
      </main>
    </div>
  );
}
