import { createHash, randomBytes } from "node:crypto";
import { exportJWK, exportPKCS8, generateKeyPair, importPKCS8, SignJWT, type JWK } from "jose";
import { audit, minutesFrom, type Ctx } from "./context";
import { decrypt, encrypt, hashToken, keyedHash, newToken } from "./crypto";
import { AuthError } from "./errors";
import { requireRecentProof, type AuthMode, type Session } from "./sessions";

/**
 * "Sign in with UVAS": an OpenID Connect provider with one flow, authorization
 * code with PKCE. Follows RFC 9700: exact redirect addresses, S256 only,
 * single-use codes and no tokens in the address bar.
 */
export const DEMO_CLIENT_ID = "uvas-demo";
const CODE_MINUTES = 1;
const TOKEN_MINUTES = 10;
const SCOPES = ["openid", "profile"];
const MAX_APPS = 10;

/** How the user signed in, in the standard words of RFC 8176. */
const METHODS: Record<AuthMode, string[]> = {
  manual: ["pwd"],
  automatic: ["pop", "user", "mfa"],
  hybrid: ["pwd", "pop", "user", "mfa"],
  recovery: ["pwd", "otp"],
};

/** Errors for the app's server, in the format OAuth defines. */
export class OAuthError extends Error {
  constructor(
    readonly error: string,
    readonly description: string,
    readonly status = 400
  ) {
    super(description);
  }
}

interface App {
  id: string;
  name: string;
  redirectUris: string[];
}

export function metadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/authorize`,
    token_endpoint: `${origin}/api/v1/oauth/token`,
    userinfo_endpoint: `${origin}/api/v1/oauth/userinfo`,
    jwks_uri: `${origin}/api/v1/oauth/jwks`,
    scopes_supported: SCOPES,
    response_types_supported: ["code"],
    response_modes_supported: ["query"],
    grant_types_supported: ["authorization_code"],
    subject_types_supported: ["pairwise"],
    id_token_signing_alg_values_supported: ["ES256"],
    token_endpoint_auth_methods_supported: ["none"],
    code_challenge_methods_supported: ["S256"],
    claims_supported: ["sub", "name", "preferred_username", "auth_time", "amr", "nonce"],
    authorization_response_iss_parameter_supported: true,
    request_parameter_supported: false,
    request_uri_parameter_supported: false,
  };
}

// ---------------------------------------------------------------- signing keys

async function signingKey(ctx: Ctx): Promise<{ kid: string; privateKey: CryptoKey }> {
  const load = () =>
    ctx.db.query<{ kid: string; sealed: string }>(
      "select kid, private_key_encrypted as sealed from signing_keys order by created_at desc, kid limit 1"
    );
  let [row] = await load();
  if (!row) {
    const pair = await generateKeyPair("ES256", { extractable: true });
    const kid = randomBytes(8).toString("hex");
    const jwk: JWK = { ...(await exportJWK(pair.publicKey)), kid, alg: "ES256", use: "sig" };
    // Of two servers starting together, only the first one's key is kept.
    await ctx.db.query(
      `insert into signing_keys (kid, public_jwk, private_key_encrypted)
       select $1, $2::jsonb, $3 where not exists (select 1 from signing_keys)`,
      [kid, JSON.stringify(jwk), encrypt(await exportPKCS8(pair.privateKey), ctx.config.pepper)]
    );
    [row] = await load();
  }
  return { kid: row!.kid, privateKey: await importPKCS8(decrypt(row!.sealed, ctx.config.pepper), "ES256") };
}

export async function publicKeys(ctx: Ctx): Promise<{ keys: unknown[] }> {
  await signingKey(ctx);
  const rows = await ctx.db.query<{ jwk: unknown }>("select public_jwk as jwk from signing_keys order by created_at desc");
  return { keys: rows.map((row) => row.jwk) };
}

/** A different id for each app, so two apps cannot compare users. */
const subjectFor = (ctx: Ctx, userId: string, appId: string) => keyedHash(`subject:${appId}:${userId}`, ctx.config.pepper);

// ---------------------------------------------------------------- authorization

async function findApp(ctx: Ctx, clientId: string): Promise<App | undefined> {
  if (clientId === DEMO_CLIENT_ID) {
    await ctx.db.query(
      `insert into applications (name, description, client_id, redirect_uris)
       values ('Maple Careers (demo)', 'Shows what another website receives.', $1, $2)
       on conflict (client_id) do update set redirect_uris = excluded.redirect_uris`,
      [DEMO_CLIENT_ID, [`${ctx.config.origin}/demo`]]
    );
  }
  const [app] = await ctx.db.query<App>(
    `select id, name, redirect_uris as "redirectUris" from applications where client_id = $1 and is_active`,
    [clientId]
  );
  return app;
}

export type AuthorizeResult =
  | { status: "sign_in" }
  | { status: "consent"; app: string; host: string; scopes: string[]; username: string }
  | { status: "redirect"; url: string };

/** Checks a request from an app. Asks for consent once, then remembers it. */
export async function authorize(
  ctx: Ctx,
  session: Session | null,
  params: Record<string, string>,
  decision: "ask" | "allow" | "deny"
): Promise<AuthorizeResult> {
  // Until the app and its address are known to be real, errors are shown here and
  // never redirected. Otherwise UVAS could be used to bounce people to any site.
  const app = await findApp(ctx, params.client_id ?? "");
  if (!app) throw new AuthError(400, "unknown_app", "This app isn't registered with UVAS.");
  const redirectUri = params.redirect_uri ?? "";
  if (!app.redirectUris.includes(redirectUri)) {
    throw new AuthError(400, "bad_redirect", "This app asked to send you to an address it hasn't registered.");
  }

  const back = (answer: Record<string, string>): AuthorizeResult => {
    const url = new URL(redirectUri);
    for (const [key, value] of Object.entries(answer)) url.searchParams.set(key, value);
    if (params.state) url.searchParams.set("state", params.state);
    url.searchParams.set("iss", ctx.config.origin);
    return { status: "redirect", url: url.href };
  };
  const problem = (error: string, description: string) => back({ error, error_description: description });

  const scopes = (params.scope ?? "").split(" ").filter((scope) => SCOPES.includes(scope));
  if (params.response_type !== "code") return problem("unsupported_response_type", "Only response_type=code is supported.");
  if (params.request || params.request_uri) return problem("request_not_supported", "Request objects are not supported.");
  if (!scopes.includes("openid")) return problem("invalid_scope", "The openid scope is required.");
  if (params.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43}$/.test(params.code_challenge ?? "")) {
    return problem("invalid_request", "PKCE with S256 is required.");
  }

  const prompts = (params.prompt ?? "").split(" ").filter(Boolean);
  const silent = prompts.includes("none");
  const maxAge = prompts.includes("login") ? 120 : params.max_age === undefined ? Infinity : Number(params.max_age);
  if (Number.isNaN(maxAge)) return problem("invalid_request", "max_age must be a number.");
  const tooOld = session && ctx.now.getTime() - session.verifiedAt.getTime() > maxAge * 1000;
  if (!session || tooOld) return silent ? problem("login_required", "The user must sign in.") : { status: "sign_in" };

  if (decision === "deny") return problem("access_denied", "The user said no.");
  if (decision === "ask") {
    const [grant] = await ctx.db.query<{ scopes: string[] }>(
      "select scopes from connected_apps where user_id = $1 and application_id = $2 and revoked_at is null",
      [session.userId, app.id]
    );
    const agreed = grant && scopes.every((scope) => grant.scopes.includes(scope)) && !prompts.includes("consent");
    if (!agreed) {
      if (silent) return problem("consent_required", "The user must agree first.");
      return { status: "consent", app: app.name, host: new URL(redirectUri).host, scopes, username: session.username };
    }
  }

  const code = newToken();
  await ctx.db.transaction(async (tx) => {
    await tx.query(
      `insert into connected_apps (user_id, application_id, scopes, last_login_at) values ($1, $2, $3, $4)
       on conflict (user_id, application_id) do update set
         scopes = excluded.scopes, last_login_at = excluded.last_login_at, revoked_at = null`,
      [session.userId, app.id, scopes, ctx.now]
    );
    await tx.query(
      `insert into authorization_codes
         (code_hash, application_id, user_id, redirect_uri, code_challenge, nonce, scopes, auth_mode, auth_time, expires_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        hashToken(code), app.id, session.userId, redirectUri, params.code_challenge, params.nonce ?? null, scopes,
        session.mode, session.verifiedAt, minutesFrom(ctx.now, CODE_MINUTES),
      ]
    );
    await audit(ctx, session.userId, "app.signed_in", "info", { app: app.name }, tx);
  });
  return back({ code });
}

// ----------------------------------------------------------------------- tokens

interface CodeRow {
  applicationId: string;
  userId: string;
  redirectUri: string;
  challenge: string;
  nonce: string | null;
  scopes: string[];
  mode: AuthMode;
  authTime: Date;
}

export async function exchangeCode(ctx: Ctx, form: URLSearchParams) {
  if (form.get("grant_type") !== "authorization_code") {
    throw new OAuthError("unsupported_grant_type", "Only authorization_code is supported.");
  }
  const app = await findApp(ctx, form.get("client_id") ?? "");
  if (!app) throw new OAuthError("invalid_client", "Unknown client_id.", 401);
  const verifier = form.get("code_verifier") ?? "";
  if (!/^[A-Za-z0-9._~-]{43,128}$/.test(verifier)) throw new OAuthError("invalid_request", "code_verifier is missing or malformed.");

  const codeHash = hashToken(form.get("code") ?? "");
  const accessToken = newToken();
  // One transaction: a second use of the code waits here, then finds and cancels the token.
  const result = await ctx.db.transaction(async (tx) => {
    const [row] = await tx.query<CodeRow>(
      `update authorization_codes set consumed_at = $2
       where code_hash = $1 and consumed_at is null and expires_at > $2
       returning application_id as "applicationId", user_id as "userId", redirect_uri as "redirectUri",
                 code_challenge as challenge, nonce, scopes, auth_mode as mode, auth_time as "authTime"`,
      [codeHash, ctx.now]
    );
    if (!row) {
      // A code used twice may have been stolen, so cancel whatever it produced.
      const [cancelled] = await tx.query<{ userId: string }>(
        `delete from access_tokens where code_hash = $1 returning user_id as "userId"`,
        [codeHash]
      );
      if (cancelled) await audit(ctx, cancelled.userId, "app.code_reused", "critical", {}, tx);
      return "The code is wrong, expired or already used.";
    }
    const challenge = createHash("sha256").update(verifier).digest("base64url");
    if (row.applicationId !== app.id || row.redirectUri !== form.get("redirect_uri") || row.challenge !== challenge) {
      return "The code does not belong to this request.";
    }
    await tx.query(
      `insert into access_tokens (token_hash, code_hash, application_id, user_id, scopes, expires_at)
       values ($1, $2, $3, $4, $5, $6)`,
      [hashToken(accessToken), codeHash, app.id, row.userId, row.scopes, minutesFrom(ctx.now, TOKEN_MINUTES)]
    );
    return row;
  });
  if (typeof result === "string") throw new OAuthError("invalid_grant", result);
  const row = result;

  const { kid, privateKey } = await signingKey(ctx);
  const issuedAt = Math.floor(ctx.now.getTime() / 1000);
  const idToken = await new SignJWT({
    ...(await profileClaims(ctx, row.userId, row.scopes)),
    ...(row.nonce ? { nonce: row.nonce } : {}),
    auth_time: Math.floor(new Date(row.authTime).getTime() / 1000),
    amr: METHODS[row.mode],
  })
    .setProtectedHeader({ alg: "ES256", kid, typ: "JWT" })
    .setIssuer(ctx.config.origin)
    .setAudience(form.get("client_id")!)
    .setSubject(subjectFor(ctx, row.userId, app.id))
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + TOKEN_MINUTES * 60)
    .sign(privateKey);

  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: TOKEN_MINUTES * 60,
    scope: row.scopes.join(" "),
    id_token: idToken,
  };
}

async function profileClaims(ctx: Ctx, userId: string, scopes: string[]): Promise<Record<string, string>> {
  if (!scopes.includes("profile")) return {};
  const [profile] = await ctx.db.query<{ name: string; preferred_username: string }>(
    "select display_name as name, username as preferred_username from profiles where id = $1",
    [userId]
  );
  return { ...profile };
}

export async function userInfo(ctx: Ctx, authorization: string | null) {
  const token = /^Bearer ([A-Za-z0-9_-]+)$/i.exec(authorization ?? "")?.[1];
  const [row] = token
    ? await ctx.db.query<{ userId: string; appId: string; scopes: string[] }>(
        `select user_id as "userId", application_id as "appId", scopes from access_tokens where token_hash = $1 and expires_at > $2`,
        [hashToken(token), ctx.now]
      )
    : [];
  if (!row) throw new OAuthError("invalid_token", "The access token is wrong or expired.", 401);
  return { sub: subjectFor(ctx, row.userId, row.appId), ...(await profileClaims(ctx, row.userId, row.scopes)) };
}

// ------------------------------------------------------------------- management

function checkRedirect(uri: string): void {
  let url: URL | undefined;
  try {
    url = new URL(uri);
  } catch {
    // handled below
  }
  const local = url && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (!url || url.hash || url.username || url.password || !(url.protocol === "https:" || (url.protocol === "http:" && local))) {
    throw new AuthError(400, "bad_redirect", `"${uri}" must be a full https address without a # part (http is fine for localhost).`);
  }
}

export async function listApps(ctx: Ctx, session: Session) {
  return ctx.db.query(
    `select id, name, client_id as "clientId", redirect_uris as "redirectUris", created_at as "createdAt"
     from applications where owner_id = $1 order by created_at`,
    [session.userId]
  );
}

export async function createApp(ctx: Ctx, session: Session, input: { name: string; redirectUris: string[] }) {
  requireRecentProof(ctx, session);
  input.redirectUris.forEach(checkRedirect);
  const [{ count }] = (await ctx.db.query<{ count: number }>("select count(*)::int as count from applications where owner_id = $1", [
    session.userId,
  ])) as [{ count: number }];
  if (count >= MAX_APPS) throw new AuthError(400, "too_many_apps", `You can register up to ${MAX_APPS} apps.`);
  const clientId = `uvas_${randomBytes(12).toString("hex")}`;
  await ctx.db.query("insert into applications (owner_id, name, client_id, redirect_uris) values ($1, $2, $3, $4)", [
    session.userId,
    input.name,
    clientId,
    input.redirectUris,
  ]);
  await audit(ctx, session.userId, "app.registered", "info", { app: input.name });
  return { clientId };
}

export async function deleteApp(ctx: Ctx, session: Session, id: string): Promise<void> {
  requireRecentProof(ctx, session);
  const gone = await ctx.db.query("delete from applications where id = $1 and owner_id = $2 returning id", [id, session.userId]);
  if (!gone.length) throw new AuthError(404, "not_found", "That app no longer exists.");
  await audit(ctx, session.userId, "app.deleted", "warning");
}

/** Takes back the permission given to an app and cancels its access at once. */
export async function disconnectApp(ctx: Ctx, session: Session, id: string): Promise<void> {
  await ctx.db.transaction(async (tx) => {
    const rows = await tx.query(
      "update connected_apps set revoked_at = $3 where application_id = $1 and user_id = $2 and revoked_at is null returning id",
      [id, session.userId, ctx.now]
    );
    if (!rows.length) throw new AuthError(404, "not_found", "That app is already disconnected.");
    // Removes the access tokens too: each one belongs to a code.
    await tx.query("delete from authorization_codes where application_id = $1 and user_id = $2", [id, session.userId]);
    await audit(ctx, session.userId, "app.disconnected", "info", {}, tx);
  });
}
