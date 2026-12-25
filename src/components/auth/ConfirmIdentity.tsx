"use client";

import { startAuthentication } from "@simplewebauthn/browser";
import { KeyRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, errorMessage } from "@/lib/api-client";
import { Button, Field, Notice } from "./ui";

/**
 * Runs changes against the API. When the server wants fresh proof of identity,
 * opens a dialog for it and then repeats the change.
 */
export function useProtectedChange(hasPasskey: boolean, afterChange: () => Promise<void>) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<(() => Promise<void>) | null>(null);
  const [code, setCode] = useState("");
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (pending) ref.current?.showModal();
    else ref.current?.close();
  }, [pending]);

  async function change(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
      await afterChange();
    } catch (cause) {
      if (cause instanceof ApiError && cause.code === "confirm_identity") setPending(() => work);
      else setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(prove: () => Promise<unknown>) {
    const work = pending;
    setError("");
    try {
      await prove();
      setPending(null);
      setCode("");
      if (work) await change(work);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  const dialog = (
    <dialog
      ref={ref}
      onClose={() => setPending(null)}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border border-slate-700 bg-[#0b1121] p-6 text-slate-100 backdrop:bg-black/70"
    >
      <h2 className="text-lg font-bold">Confirm it&apos;s you</h2>
      <p className="mt-1 text-sm text-slate-400">This is a sensitive change, so we check again.</p>
      <div className="mt-5 space-y-4">
        {hasPasskey ? (
          <Button
            className="w-full"
            onClick={() =>
              confirm(async () => {
                const optionsJSON = await api<Parameters<typeof startAuthentication>[0]["optionsJSON"]>("POST", "confirm/options", {});
                await api("POST", "confirm/passkey", { response: await startAuthentication({ optionsJSON }) });
              })
            }
          >
            <KeyRound className="h-4 w-4" />
            Use passkey
          </Button>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void confirm(() => api("POST", "confirm/code", { code }));
            }}
          >
            <Field label="Variable password for this minute" type="password" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value)} />
            <Button type="submit" className="w-full">
              Confirm
            </Button>
          </form>
        )}
        <Button tone="quiet" className="w-full" onClick={() => setPending(null)}>
          Cancel
        </Button>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </dialog>
  );

  return { change, busy, error: pending ? "" : error, setError, dialog };
}
