import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import * as accounts from "./accounts";
import type { AuthConfig } from "./config";
import type { Ctx } from "./context";
import type { Db } from "./db";
import { AuthError } from "./errors";
import * as passkeys from "./passkeys";
import * as sessions from "./sessions";

const MAX_BODY_BYTES = 32 * 1024;

const username = z.string().trim().regex(/^[A-Za-z0-9_.-]{3,40}$/, "Use 3 to 40 letters, numbers, dots, dashes or underscores.");
const code = z.string().min(1).max(128);
const pattern = z.object({
  dsl: z.string().min(1).max(2000),
  joinSeparator: z.string().max(4).default(""),
  timezone: z.string().min(1).max(64),
  secret: z.string().max(64),
  code,
});
const id = z.object({ id: z.uuid() });
const deviceName = z.string().trim().min(1).max(80);
// The WebAuthn library validates the contents; this only checks the outer shape.
const webauthn = z.looseObject({
  id: z.string().min(1).max(1400),
  rawId: z.string(),
  type: z.literal("public-key"),
  response: z.looseObject({ clientDataJSON: z.string() }),
});
const asAssertion = (value: unknown) => value as AuthenticationResponseJSON;
const asAttestation = (value: unknown) => value as RegistrationResponseJSON;

interface Call {
  ctx: Ctx;
  body: unknown;
  cookies: Map<string, string>;
  setCookie(name: "session" | "ticket", value: string | null): void;
}
type Handler = (call: Call) => Promise<unknown>;

const session = (call: Call) => sessions.requireSession(call.ctx, call.cookies.get("session"));

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  throw new AuthError(400, "invalid_input", result.error.issues[0]?.message ?? "Invalid input.");
}

function signIn(call: Call, token: string) {
  call.setCookie("session", token);
  call.setCookie("ticket", null);
  return { status: "signed_in" };
}

const ROUTES: Record<string, Handler> = {
  "GET account": async (call) => accounts.accountOverview(call.ctx, await session(call)),

  "POST signup": async (call) => {
    const input = parse(pattern.extend({ username, displayName: z.string().trim().min(1).max(80) }), call.body);
    return signIn(call, (await accounts.signUp(call.ctx, input)).sessionToken);
  },

  "POST login": async (call) => {
    const input = parse(z.object({ username: z.string().trim().min(1).max(80), code }), call.body);
    const step = await accounts.loginWithCode(call.ctx, input);
    if (step.status === "signed_in") return signIn(call, step.sessionToken);
    call.setCookie("ticket", step.ticket);
    return { status: step.status };
  },
  "POST login/second-factor/options": (call) => passkeys.startSecondFactor(call.ctx, call.cookies.get("ticket")),
  "POST login/second-factor": async (call) => {
    const { response } = parse(z.object({ response: webauthn }), call.body);
    return signIn(call, await passkeys.finishSecondFactor(call.ctx, call.cookies.get("ticket"), asAssertion(response)));
  },
  "POST login/recovery": async (call) => {
    const input = parse(z.object({ code: z.string().min(1).max(40) }), call.body);
    return signIn(call, await passkeys.finishWithRecoveryCode(call.ctx, call.cookies.get("ticket"), input.code));
  },
  "POST login/passkey/options": (call) => passkeys.startPasskeyLogin(call.ctx),
  "POST login/passkey": async (call) => {
    const { response } = parse(z.object({ response: webauthn }), call.body);
    return signIn(call, await passkeys.finishPasskeyLogin(call.ctx, asAssertion(response)));
  },
  "POST logout": async (call) => {
    await sessions.signOut(call.ctx, await session(call));
    call.setCookie("session", null);
  },

  "POST confirm/options": async (call) => passkeys.startStepUp(call.ctx, await session(call)),
  "POST confirm/passkey": async (call) => {
    const { response } = parse(z.object({ response: webauthn }), call.body);
    await passkeys.finishStepUp(call.ctx, await session(call), asAssertion(response));
  },
  "POST confirm/code": async (call) => {
    const input = parse(z.object({ code }), call.body);
    const current = await session(call);
    await accounts.confirmWithCode(call.ctx, current, input.code);
    await sessions.markVerified(call.ctx, current);
  },

  "POST pattern": async (call) => accounts.changePattern(call.ctx, await session(call), parse(pattern, call.body)),
  "POST passkeys/options": async (call) => passkeys.startRegistration(call.ctx, await session(call)),
  "POST passkeys": async (call) => {
    const input = parse(z.object({ response: webauthn, name: deviceName }), call.body);
    return passkeys.finishRegistration(call.ctx, await session(call), { ...input, response: asAttestation(input.response) });
  },
  "POST passkeys/rename": async (call) => {
    const input = parse(id.extend({ name: deviceName }), call.body);
    await passkeys.renamePasskey(call.ctx, await session(call), input.id, input.name);
  },
  "POST passkeys/revoke": async (call) => passkeys.revokePasskey(call.ctx, await session(call), parse(id, call.body).id),
  "POST recovery-codes": async (call) => ({
    recoveryCodes: await passkeys.regenerateRecoveryCodes(call.ctx, await session(call)),
  }),
  "POST sessions/revoke": async (call) => sessions.revokeSession(call.ctx, await session(call), parse(id, call.body).id),
};

const COOKIES = {
  session: { path: "/", maxAge: sessions.SESSION_HOURS * 3600 },
  ticket: { path: "/", maxAge: accounts.TICKET_MINUTES * 60 },
} as const;

async function readBody(request: Request): Promise<unknown> {
  if (request.method !== "POST") return undefined;
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) throw new AuthError(413, "too_large", "Request is too large.");
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AuthError(400, "invalid_json", "Request is not valid JSON.");
  }
}

export interface RouterOptions {
  db: Db;
  config: AuthConfig;
  now?: () => Date;
}

/** The whole auth API as one function: Request in, Response out. */
export async function handle(request: Request, route: string, options: RouterOptions): Promise<Response> {
  const { config } = options;
  // __Host- cookies cannot be set by a sibling subdomain, but browsers require HTTPS for them.
  const cookieName = (name: string) => `${config.secureCookies ? "__Host-" : ""}uvas_${name}`;
  const headers = new Headers({ "cache-control": "no-store" });

  try {
    const handler = Object.hasOwn(ROUTES, `${request.method} ${route}`) ? ROUTES[`${request.method} ${route}`] : undefined;
    if (!handler) throw new AuthError(404, "not_found", "Not found.");

    // Cross-site request forgery: browsers always send Origin on POST and pages cannot fake it.
    if (request.method === "POST" && request.headers.get("origin") !== config.origin) {
      throw new AuthError(403, "bad_origin", "Request came from another site.");
    }

    const jar = new Map(
      (request.headers.get("cookie") ?? "").split(";").map((pair): [string, string] => {
        const at = pair.indexOf("=");
        return [pair.slice(0, at).trim(), pair.slice(at + 1).trim()];
      })
    );
    const cookies = new Map<string, string>();
    for (const name of ["session", "ticket"]) {
      const value = jar.get(cookieName(name));
      if (value) cookies.set(name, value);
    }

    const result = await handler({
      ctx: {
        db: options.db,
        config,
        now: options.now?.() ?? new Date(),
        ip: config.trustProxy ? (request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null) : null,
        userAgent: request.headers.get("user-agent"),
      },
      body: await readBody(request),
      cookies,
      setCookie(name, value) {
        const { path, maxAge } = COOKIES[name];
        headers.append(
          "set-cookie",
          `${cookieName(name)}=${value ?? ""}; Path=${path}; Max-Age=${value ? maxAge : 0}; HttpOnly; SameSite=Strict${config.secureCookies ? "; Secure" : ""}`
        );
      },
    });
    return Response.json(result ?? { ok: true }, { headers });
  } catch (error) {
    if (error instanceof AuthError) {
      return Response.json({ error: { code: error.code, message: error.message } }, { status: error.status, headers });
    }
    console.error("Unhandled auth error", error);
    return Response.json({ error: { code: "server_error", message: "Something went wrong." } }, { status: 500, headers });
  }
}
