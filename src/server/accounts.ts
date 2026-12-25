import { createHash, randomBytes } from "node:crypto";
import {
  acceptedFrames,
  ACCEPTED_MINUTE_OFFSETS,
  checkSecret,
  compileRecipe,
  compileSavedRecipe,
  extractSecret,
  type CompiledRecipe,
  type Frame,
} from "@/lib/variable-login";
import { audit, clearAccountLimit, limitByAccount, limitByIp, minutesFrom, removeExpired, type Ctx } from "./context";
import { hashSecret, hashToken, newToken, verifySecret } from "./crypto";
import { AuthError } from "./errors";
import { listApps } from "./oidc";
import { createSession, requireRecentProof, type Session } from "./sessions";

export const TICKET_MINUTES = 5;

export interface PatternInput {
  dsl: string;
  joinSeparator: string;
  timezone: string;
  secret: string;
  /** The full code for right now: proves the user can actually produce it. */
  code: string;
}

export type LoginStep =
  | { status: "signed_in"; sessionToken: string }
  | { status: "passkey_required"; ticket: string };

const wrongCredentials = () => new AuthError(401, "wrong_credentials", "Username or variable password is wrong.");

const frameHash = (frame: Frame) =>
  createHash("sha256").update(JSON.stringify([frame.prefix, frame.suffix])).digest("base64url");

function checkPattern(ctx: Ctx, input: PatternInput): { recipe: CompiledRecipe; frame: Frame } {
  const compiled = compileRecipe(input);
  if (!compiled.ok) throw new AuthError(400, "bad_pattern", compiled.error);
  const secretProblem = checkSecret(input.secret);
  if (secretProblem) throw new AuthError(400, "weak_secret", secretProblem);
  const frame = acceptedFrames(compiled.recipe, ctx.now).find((f) => extractSecret(f, input.code) === input.secret);
  if (!frame) {
    throw new AuthError(400, "practice_failed", "The practice code doesn't match your pattern for this minute. Try again.");
  }
  return { recipe: compiled.recipe, frame };
}

async function refuseGuessable(ctx: Ctx, username: string, secret: string): Promise<void> {
  if (secret.toLowerCase().includes(username.toLowerCase())) {
    throw new AuthError(400, "weak_secret", "Your secret must not contain your username.");
  }
  const leaks = await ctx.checkBreach(secret);
  if (leaks) {
    throw new AuthError(
      400,
      "leaked_secret",
      `This secret appears ${leaks.toLocaleString("en-US")} times in known password leaks. Choose another one.`
    );
  }
}

export async function signUp(
  ctx: Ctx,
  input: PatternInput & { username: string; displayName: string }
): Promise<{ sessionToken: string }> {
  await limitByIp(ctx);
  const { frame } = checkPattern(ctx, input);
  await refuseGuessable(ctx, input.username, input.secret);
  const secretHash = await hashSecret(input.secret, ctx.config.pepper);

  return ctx.db.transaction(async (tx) => {
    const [user] = await tx.query<{ id: string }>(
      `insert into profiles (username, display_name, default_timezone) values ($1, $2, $3)
       on conflict do nothing returning id`,
      [input.username, input.displayName, input.timezone]
    );
    if (!user) throw new AuthError(409, "username_taken", "That username is taken.");
    await tx.query(
      "insert into login_credentials (user_id, recipe_dsl, join_separator, secret_hash) values ($1, $2, $3, $4)",
      [user.id, input.dsl, input.joinSeparator, secretHash]
    );
    await tx.query("insert into used_code_frames (user_id, frame_hash, used_at) values ($1, $2, $3)", [user.id, frameHash(frame), ctx.now]);
    await audit(ctx, user.id, "account.created", "info", {}, tx);
    return { sessionToken: await createSession(ctx, user.id, "manual", null, tx) };
  });
}

interface Credential {
  userId: string;
  dsl: string;
  joinSeparator: string;
  secretHash: string;
  timezone: string;
}

let decoy: Promise<string> | undefined;
const DECOY_RECIPE = { dsl: "FIRST_CHAR(DAY) + USER_CONSTANT + TIME", joinSeparator: "", timezone: "UTC" };

/**
 * Checks a full code. Every call performs the same number of slow hashes, whether
 * the account exists or the variable part matched, so response time does not say
 * which half of a guess was right.
 */
async function verifyCode(ctx: Ctx, credential: Credential | undefined, code: string): Promise<Frame | null> {
  const compiled = compileSavedRecipe(credential ?? DECOY_RECIPE);
  const frames = compiled.ok ? acceptedFrames(compiled.recipe, ctx.now) : [];
  decoy ??= hashSecret(randomBytes(16).toString("hex"), ctx.config.pepper);
  const decoyHash = await decoy;

  let matched: Frame | null = null;
  for (let i = 0; i < ACCEPTED_MINUTE_OFFSETS.length; i++) {
    const frame = frames[i];
    const secret = frame ? extractSecret(frame, code) : null;
    const right = await verifySecret(secret ?? "decoy", secret && credential ? credential.secretHash : decoyHash, ctx.config.pepper);
    if (right && credential && secret && frame && !matched) matched = frame;
  }
  return matched;
}

/** Each variable part opens the account once, even if two requests race. */
async function claimFrame(ctx: Ctx, userId: string, frame: Frame): Promise<void> {
  const claimed = await ctx.db.query(
    `insert into used_code_frames (user_id, frame_hash, used_at) values ($1, $2, $3)
     on conflict do nothing returning user_id`,
    [userId, frameHash(frame), ctx.now]
  );
  if (!claimed.length) {
    await audit(ctx, userId, "login.code_reused", "warning");
    throw new AuthError(401, "code_used", "This code was already used. Wait for the next minute and type the new one.");
  }
}

async function findCredential(ctx: Ctx, where: "lower(p.username) = lower($1)" | "p.id = $1", value: string) {
  const [row] = await ctx.db.query<Credential>(
    `select c.user_id as "userId", c.recipe_dsl as dsl, c.join_separator as "joinSeparator",
            c.secret_hash as "secretHash", p.default_timezone as timezone
     from login_credentials c join profiles p on p.id = c.user_id where ${where}`,
    [value]
  );
  return row;
}

export async function loginWithCode(ctx: Ctx, input: { username: string; code: string }): Promise<LoginStep> {
  await limitByIp(ctx);
  await limitByAccount(ctx, input.username);

  const credential = await findCredential(ctx, "lower(p.username) = lower($1)", input.username);
  const frame = await verifyCode(ctx, credential, input.code);
  if (!frame || !credential) {
    if (credential) await audit(ctx, credential.userId, "login.code_rejected", "warning");
    throw wrongCredentials();
  }
  await claimFrame(ctx, credential.userId, frame);
  await clearAccountLimit(ctx, input.username);
  await removeExpired(ctx);

  const devices = await ctx.db.query("select 1 from registered_devices where user_id = $1 and revoked_at is null limit 1", [credential.userId]);
  if (!devices.length) {
    await audit(ctx, credential.userId, "login.succeeded", "info", { mode: "manual" });
    return { status: "signed_in", sessionToken: await createSession(ctx, credential.userId, "manual") };
  }
  const ticket = newToken();
  await ctx.db.query("insert into login_tickets (user_id, token_hash, expires_at, created_at) values ($1, $2, $3, $4)", [
    credential.userId,
    hashToken(ticket),
    minutesFrom(ctx.now, TICKET_MINUTES),
    ctx.now,
  ]);
  return { status: "passkey_required", ticket };
}

/** Confirms a signed-in user by variable password. Only for accounts without a passkey. */
export async function confirmWithCode(ctx: Ctx, session: Session, code: string): Promise<void> {
  const devices = await ctx.db.query("select 1 from registered_devices where user_id = $1 and revoked_at is null limit 1", [session.userId]);
  if (devices.length) throw new AuthError(403, "use_passkey", "Confirm with your passkey.");
  await limitByAccount(ctx, session.username);
  const frame = await verifyCode(ctx, await findCredential(ctx, "p.id = $1", session.userId), code);
  if (!frame) throw new AuthError(401, "wrong_credentials", "That variable password is wrong.");
  await claimFrame(ctx, session.userId, frame);
  await clearAccountLimit(ctx, session.username);
}

export async function changePattern(ctx: Ctx, session: Session, input: PatternInput): Promise<void> {
  requireRecentProof(ctx, session);
  const { frame } = checkPattern(ctx, input);
  await refuseGuessable(ctx, session.username, input.secret);
  const secretHash = await hashSecret(input.secret, ctx.config.pepper);
  await ctx.db.transaction(async (tx) => {
    await tx.query(
      "update login_credentials set recipe_dsl = $2, join_separator = $3, secret_hash = $4, updated_at = $5 where user_id = $1",
      [session.userId, input.dsl, input.joinSeparator, secretHash, ctx.now]
    );
    await tx.query("update profiles set default_timezone = $2 where id = $1", [session.userId, input.timezone]);
    await tx.query("delete from used_code_frames where user_id = $1", [session.userId]);
    await tx.query("insert into used_code_frames (user_id, frame_hash, used_at) values ($1, $2, $3)", [session.userId, frameHash(frame), ctx.now]);
    await tx.query("update login_tickets set consumed_at = $2 where user_id = $1 and consumed_at is null", [session.userId, ctx.now]);
    await tx.query(
      "update authentication_sessions set revoked_at = $3 where user_id = $1 and id <> $2 and revoked_at is null",
      [session.userId, session.id, ctx.now]
    );
    await audit(ctx, session.userId, "pattern.changed", "warning", {}, tx);
  });
}

export async function accountOverview(ctx: Ctx, session: Session) {
  const [[profile], devices, sessions, events, [recovery], apps] = await Promise.all([
    ctx.db.query(
      `select p.username, p.display_name as "displayName", p.default_timezone as timezone,
              c.recipe_dsl as dsl, c.join_separator as "joinSeparator", c.updated_at as "patternUpdatedAt"
       from profiles p join login_credentials c on c.user_id = p.id where p.id = $1`,
      [session.userId]
    ),
    ctx.db.query(
      `select id, device_name as name, device_type as type, backed_up as "backedUp",
              created_at as "createdAt", last_used_at as "lastUsedAt"
       from registered_devices where user_id = $1 and revoked_at is null order by created_at`,
      [session.userId]
    ),
    ctx.db.query(
      `select id, auth_mode as mode, user_agent as "userAgent", created_at as "createdAt", id = $2 as current
       from authentication_sessions where user_id = $1 and revoked_at is null and expires_at > $3 order by created_at desc`,
      [session.userId, session.id, ctx.now]
    ),
    ctx.db.query(
      `select id, event_type as event, severity, created_at as "createdAt"
       from audit_logs where user_id = $1 order by created_at desc limit 25`,
      [session.userId]
    ),
    ctx.db.query<{ left: number }>(
      `select count(*)::int as left from recovery_methods
       where user_id = $1 and method_type = 'recovery_code_set' and remaining_uses > 0 and revoked_at is null`,
      [session.userId]
    ),
    ctx.db.query(
      `select a.id, a.name, g.scopes, g.last_login_at as "lastUsedAt"
       from connected_apps g join applications a on a.id = g.application_id
       where g.user_id = $1 and g.revoked_at is null order by a.name`,
      [session.userId]
    ),
  ]);
  return { profile, devices, sessions, events, apps, recoveryCodesLeft: recovery!.left, mode: session.mode };
}

/** Everything UVAS holds about the user, except hashes and keys, which only matter to an attacker. */
export async function exportData(ctx: Ctx, session: Session) {
  const { profile, devices, sessions, apps } = await accountOverview(ctx, session);
  const events = await ctx.db.query(
    `select event_type as event, severity, metadata, created_at as "createdAt"
     from audit_logs where user_id = $1 order by created_at`,
    [session.userId]
  );
  await audit(ctx, session.userId, "account.exported");
  return { exportedAt: ctx.now, profile, devices, sessions, apps, registeredApps: await listApps(ctx, session), events };
}

/** Deletes the account and everything linked to it. Log entries stay, without the user. */
export async function deleteAccount(ctx: Ctx, session: Session, username: string): Promise<void> {
  requireRecentProof(ctx, session);
  if (username.toLowerCase() !== session.username.toLowerCase()) {
    throw new AuthError(400, "wrong_username", "Type your username exactly to delete the account.");
  }
  await ctx.db.transaction(async (tx) => {
    await audit(ctx, null, "account.deleted", "warning", {}, tx);
    await tx.query("delete from profiles where id = $1", [session.userId]);
  });
}
