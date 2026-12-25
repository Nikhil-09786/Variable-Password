"use client";

import { startRegistration } from "@simplewebauthn/browser";
import { Download, KeyRound, LogOut, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useProtectedChange } from "@/components/auth/ConfirmIdentity";
import { emptyDraft, PatternForm } from "@/components/auth/PatternForm";
import { Button, Card, Field, Notice } from "@/components/auth/ui";
import { AppShell } from "@/components/layout/AppShell";
import { api, ApiError, errorMessage } from "@/lib/api-client";

interface Account {
  profile: { username: string; displayName: string; timezone: string; dsl: string; joinSeparator: string; patternUpdatedAt: string };
  devices: { id: string; name: string; type: string; backedUp: boolean; createdAt: string; lastUsedAt: string | null }[];
  sessions: { id: string; mode: string; userAgent: string | null; createdAt: string; current: boolean }[];
  events: { id: string; event: string; severity: "info" | "warning" | "critical"; createdAt: string }[];
  apps: { id: string; name: string; lastUsedAt: string }[];
  recoveryCodesLeft: number;
}

const EVENTS: Record<string, string> = {
  "account.created": "Account created",
  "login.succeeded": "Signed in",
  "login.code_rejected": "Wrong variable password",
  "login.code_reused": "A used code was tried again",
  "passkey.added": "Passkey added",
  "passkey.removed": "Passkey removed",
  "passkey.rejected": "Passkey check failed",
  "passkey.possible_clone": "Passkey may have been copied. Remove it.",
  "pattern.changed": "Variable password changed",
  "recovery.codes_created": "New recovery codes created",
  "recovery.code_used": "Signed in with a recovery code",
  "recovery.code_rejected": "Wrong recovery code",
  "session.revoked": "A session was ended",
  "session.signed_out": "Signed out",
  "app.signed_in": "Signed in to another app",
  "app.disconnected": "App disconnected",
  "app.registered": "App registered",
  "app.deleted": "App deleted",
  "app.code_reused": "An app sign-in code was used twice. Access was cancelled.",
  "account.exported": "Data downloaded",
};
const MODES: Record<string, string> = {
  manual: "Variable password",
  automatic: "Passkey",
  hybrid: "Variable password + passkey",
  recovery: "Recovery code",
};
const DOT = { info: "bg-slate-500", warning: "bg-amber-400", critical: "bg-rose-500" };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function browserName(agent: string | null): string {
  if (!agent) return "Unknown browser";
  const browser = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" : /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "Browser";
  const system = /Android/.test(agent) ? "Android" : /iPhone|iPad/.test(agent) ? "iOS" : /Windows/.test(agent) ? "Windows" : /Mac OS/.test(agent) ? "macOS" : /Linux/.test(agent) ? "Linux" : "";
  return system ? `${browser} on ${system}` : browser;
}

export default function AccountPage() {
  const router = useRouter();
  const [account, setAccount] = useState<Account | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [loadError, setLoadError] = useState("");
  const [deleteName, setDeleteName] = useState("");

  const load = useCallback(async () => {
    try {
      setAccount(await api<Account>("GET", "account"));
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "signed_out") router.replace("/login");
      else setLoadError(errorMessage(cause));
    }
  }, [router]);
  useEffect(() => void load(), [load]);

  const { change, busy, error, dialog } = useProtectedChange(Boolean(account?.devices.length), load);

  const addPasskey = () =>
    change(async () => {
      const optionsJSON = await api<Parameters<typeof startRegistration>[0]["optionsJSON"]>("POST", "passkeys/options", {});
      const response = await startRegistration({ optionsJSON });
      const { recoveryCodes } = await api<{ recoveryCodes: string[] | null }>("POST", "passkeys", {
        name: browserName(navigator.userAgent),
        response,
      });
      if (recoveryCodes) setCodes(recoveryCodes);
    });

  if (!account) {
    return (
      <AppShell>
        <div className="mx-auto max-w-3xl px-6 py-12 text-sm text-slate-400">{loadError ? <Notice tone="error">{loadError}</Notice> : "Loading your account…"}</div>
      </AppShell>
    );
  }
  const { profile, devices, sessions, events, apps, recoveryCodesLeft } = account;

  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">{profile.displayName}</h1>
            <p className="text-sm text-slate-400">@{profile.username}</p>
          </div>
          <Button
            tone="quiet"
            onClick={async () => {
              await api("POST", "logout", {}).catch(() => {});
              router.push("/login");
            }}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
        </div>

        {error && <Notice tone="error">{error}</Notice>}

        {codes && (
          <Card title="Save your recovery codes" note="Each one replaces your passkey once if you lose your device. They won't be shown again.">
            <ul data-testid="recovery-codes" className="grid gap-2 font-mono text-sm text-slate-100 sm:grid-cols-2">
              {codes.map((code) => (
                <li key={code} className="rounded-lg border border-slate-800 bg-black/40 px-3 py-2">
                  {code}
                </li>
              ))}
            </ul>
            <div className="flex gap-3">
              <Button tone="quiet" onClick={() => navigator.clipboard.writeText(codes.join("\n"))}>
                Copy all
              </Button>
              <Button onClick={() => setCodes(null)}>I saved them</Button>
            </div>
          </Card>
        )}

        <Card
          title="Passkeys"
          note={
            devices.length
              ? "Signing in needs your variable password and one of these."
              : "Your account relies on the variable password alone. Add a passkey so a stolen code is not enough."
          }
        >
          {devices.map((device) => (
            <div key={device.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
              <div className="flex items-center gap-3">
                <KeyRound className="h-4 w-4 text-sky-300" />
                <div>
                  <p className="text-sm font-semibold text-slate-100">{device.name}</p>
                  <p className="text-xs text-slate-400">
                    Added {when(device.createdAt)}
                    {device.lastUsedAt ? ` · last used ${when(device.lastUsedAt)}` : ""}
                    {device.backedUp ? " · synced" : ""}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  tone="quiet"
                  onClick={() => {
                    const name = window.prompt("Name for this passkey", device.name)?.trim();
                    if (name) void change(async () => void (await api("POST", "passkeys/rename", { id: device.id, name })));
                  }}
                >
                  Rename
                </Button>
                <Button
                  tone="danger"
                  onClick={() => {
                    const last = devices.length === 1 ? " It is your only one, so your variable password alone will open the account." : "";
                    if (window.confirm(`Remove "${device.name}"?${last}`)) {
                      void change(async () => void (await api("POST", "passkeys/revoke", { id: device.id })));
                    }
                  }}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))}
          <Button disabled={busy} onClick={addPasskey}>
            <Plus className="h-4 w-4" />
            Add a passkey
          </Button>
        </Card>

        {devices.length > 0 && (
          <Card title="Recovery codes" note={`${recoveryCodesLeft} unused ${recoveryCodesLeft === 1 ? "code" : "codes"} left.`}>
            <Button
              tone="quiet"
              disabled={busy}
              onClick={() => change(async () => setCodes((await api<{ recoveryCodes: string[] }>("POST", "recovery-codes", {})).recoveryCodes))}
            >
              Replace with new codes
            </Button>
          </Card>
        )}

        <Card title="Variable password" note={`Last changed ${when(profile.patternUpdatedAt)}. Times follow ${profile.timezone}.`}>
          {editing ? (
            <form
              className="space-y-5"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                void change(async () => {
                  await api("POST", "pattern", draft);
                  setEditing(false);
                  setDraft(emptyDraft);
                });
              }}
            >
              <PatternForm draft={draft} onChange={setDraft} />
              <div className="flex gap-3">
                <Button type="submit" disabled={busy}>
                  Save new password
                </Button>
                <Button tone="quiet" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          ) : (
            <>
              <pre className="overflow-x-auto rounded-xl border border-slate-800 bg-black/40 p-3.5 font-mono text-xs leading-relaxed text-sky-200">{profile.dsl}</pre>
              <Button
                tone="quiet"
                onClick={() => {
                  setDraft({ ...emptyDraft, dsl: profile.dsl, joinSeparator: profile.joinSeparator, timezone: profile.timezone });
                  setEditing(true);
                }}
              >
                Change
              </Button>
            </>
          )}
        </Card>

        <Card title="Where you're signed in">
          {sessions.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3 first-of-type:border-0 first-of-type:pt-0">
              <div>
                <p className="text-sm font-medium text-slate-100">
                  {browserName(item.userAgent)}
                  {item.current && <span className="ml-2 text-xs text-emerald-300">This session</span>}
                </p>
                <p className="text-xs text-slate-400">
                  {MODES[item.mode]} · {when(item.createdAt)}
                </p>
              </div>
              {!item.current && (
                <Button tone="quiet" onClick={() => change(async () => void (await api("POST", "sessions/revoke", { id: item.id })))}>
                  End
                </Button>
              )}
            </div>
          ))}
        </Card>

        <Card
          title="Connected apps"
          note={apps.length ? "Sites you signed in to with UVAS." : "Sites you sign in to with UVAS will appear here. Try the demo app to see how it works."}
        >
          {apps.map((app) => (
            <div key={app.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-slate-100">{app.name}</p>
                <p className="text-xs text-slate-400">Last used {when(app.lastUsedAt)}</p>
              </div>
              <Button tone="quiet" onClick={() => change(async () => void (await api("POST", "apps/disconnect", { id: app.id })))}>
                Disconnect
              </Button>
            </div>
          ))}
        </Card>

        <Card title="Security activity">
          <ul className="space-y-2.5">
            {events.map((event) => (
              <li key={event.id} className="flex items-center gap-3 text-sm">
                <span className={`h-2 w-2 shrink-0 rounded-full ${DOT[event.severity]}`} />
                <span className="flex-1 text-slate-200">{EVENTS[event.event] ?? event.event}</span>
                <time className="text-xs text-slate-400">{when(event.createdAt)}</time>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="Your data" note="Download everything UVAS holds about you, or delete it for good.">
          <Button
            tone="quiet"
            disabled={busy}
            onClick={() =>
              change(async () => {
                const data = await api("POST", "account/export", {});
                const link = document.createElement("a");
                link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
                link.download = "uvas-data.json";
                link.click();
                URL.revokeObjectURL(link.href);
              })
            }
          >
            <Download className="h-4 w-4" />
            Download my data
          </Button>
          <form
            className="space-y-4 border-t border-slate-800 pt-4"
            onSubmit={(event) => {
              event.preventDefault();
              void change(async () => {
                await api("POST", "account/delete", { username: deleteName });
                router.replace("/");
              });
            }}
          >
            <Field
              label={`To delete your account, type ${profile.username}`}
              autoComplete="off"
              autoCapitalize="none"
              value={deleteName}
              onChange={(e) => setDeleteName(e.target.value)}
              hint="This removes your account, passkeys and apps. It can't be undone."
            />
            <Button type="submit" tone="danger" disabled={busy || deleteName.toLowerCase() !== profile.username.toLowerCase()}>
              Delete account
            </Button>
          </form>
        </Card>
      </div>

      {dialog}
    </AppShell>
  );
}
