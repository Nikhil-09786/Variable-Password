import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { audit, limitByIp, minutesFrom, type Ctx } from "./context";
import { hashToken, newRecoveryCode, normaliseRecoveryCode } from "./crypto";
import type { Db } from "./db";
import { AuthError } from "./errors";
import { createSession, markVerified, requireRecentProof, revokeOtherSessions, type Session } from "./sessions";

const CHALLENGE_MINUTES = 5;
const RECOVERY_CODES = 10;
const TICKET_ATTEMPTS = 5;

type Purpose = "registration" | "authentication" | "second_factor" | "step_up";

interface Device {
  id: string;
  userId: string;
  credentialId: string;
  publicKey: Uint8Array;
  signCount: number | string;
  transports: AuthenticatorTransport[];
}

const rejected = () => new AuthError(401, "passkey_rejected", "That passkey could not be verified.");

async function activeDevices(ctx: Ctx, userId: string): Promise<Device[]> {
  return ctx.db.query<Device>(
    `select id, user_id as "userId", credential_id as "credentialId", public_key_cose as "publicKey",
            sign_count as "signCount", transports
     from registered_devices where user_id = $1 and revoked_at is null`,
    [userId]
  );
}

async function saveChallenge(ctx: Ctx, challenge: string, purpose: Purpose, userId: string | null): Promise<void> {
  await ctx.db.query(
    `insert into authentication_challenges
       (user_id, purpose, challenge_b64url, rp_id, expected_origin, expires_at, created_at)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [userId, purpose, challenge, ctx.config.rpId, ctx.config.origin, minutesFrom(ctx.now, CHALLENGE_MINUTES), ctx.now]
  );
}

/** Marks a challenge as used in one statement, so it can never be answered twice. */
async function consumeChallenge(ctx: Ctx, clientDataJSON: string, purpose: Purpose, userId: string | null): Promise<string> {
  let challenge: unknown;
  try {
    challenge = JSON.parse(Buffer.from(clientDataJSON, "base64url").toString("utf8")).challenge;
  } catch {
    throw rejected();
  }
  if (typeof challenge !== "string") throw rejected();
  const used = await ctx.db.query(
    `update authentication_challenges set consumed_at = $4
     where challenge_b64url = $1 and purpose = $2 and user_id is not distinct from $3
       and consumed_at is null and expires_at > $4 returning id`,
    [challenge, purpose, userId, ctx.now]
  );
  if (!used.length) throw new AuthError(401, "challenge_expired", "That request expired or was already used. Try again.");
  return challenge;
}

// ---------------------------------------------------------------- registration

export async function startRegistration(ctx: Ctx, session: Session) {
  requireRecentProof(ctx, session);
  const devices = await activeDevices(ctx, session.userId);
  const options = await generateRegistrationOptions({
    rpName: ctx.config.rpName,
    rpID: ctx.config.rpId,
    userID: new TextEncoder().encode(session.userId),
    userName: session.username,
    attestationType: "none",
    excludeCredentials: devices.map((d) => ({ id: d.credentialId, transports: d.transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
  });
  await saveChallenge(ctx, options.challenge, "registration", session.userId);
  return options;
}

export async function finishRegistration(
  ctx: Ctx,
  session: Session,
  input: { response: RegistrationResponseJSON; name: string }
): Promise<{ recoveryCodes: string[] | null }> {
  requireRecentProof(ctx, session);
  const expectedChallenge = await consumeChallenge(ctx, input.response.response.clientDataJSON, "registration", session.userId);
  const result = await verifyRegistrationResponse({
    response: input.response,
    expectedChallenge,
    expectedOrigin: ctx.config.origin,
    expectedRPID: ctx.config.rpId,
    requireUserVerification: true,
  }).catch(() => null);
  if (!result?.verified) throw rejected();
  const { credential, credentialDeviceType, credentialBackedUp, aaguid } = result.registrationInfo;

  return ctx.db.transaction(async (tx) => {
    const [{ count }] = (await tx.query<{ count: number }>(
      "select count(*)::int as count from registered_devices where user_id = $1 and revoked_at is null",
      [session.userId]
    )) as [{ count: number }];
    const added = await tx.query(
      `insert into registered_devices
         (user_id, device_name, credential_id, public_key_cose, sign_count, transports, aaguid, device_type, backed_up, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) on conflict do nothing returning id`,
      [
        session.userId, input.name, credential.id, Buffer.from(credential.publicKey), credential.counter,
        credential.transports ?? [], aaguid, credentialDeviceType, credentialBackedUp, ctx.now,
      ]
    );
    if (!added.length) throw new AuthError(409, "passkey_exists", "That passkey is already registered.");
    await audit(ctx, session.userId, "passkey.added", "warning", { name: input.name }, tx);
    if (count > 0) return { recoveryCodes: null };
    // From now on a passkey is required, so sessions opened without one must end.
    await revokeOtherSessions(ctx, session, tx);
    return { recoveryCodes: await replaceRecoveryCodes(ctx, session.userId, tx) };
  });
}

// -------------------------------------------------------------- authentication

async function requireTicket(ctx: Ctx, ticket: string | undefined): Promise<{ id: string; userId: string }> {
  if (ticket) {
    const [row] = await ctx.db.query<{ id: string; userId: string }>(
      `select id, user_id as "userId" from login_tickets where token_hash = $1 and consumed_at is null and expires_at > $2`,
      [hashToken(ticket), ctx.now]
    );
    if (row) return row;
  }
  throw new AuthError(401, "start_again", "Enter your variable password first.");
}

async function consumeTicket(ctx: Ctx, id: string, tx: Db): Promise<void> {
  const used = await tx.query("update login_tickets set consumed_at = $2 where id = $1 and consumed_at is null returning id", [id, ctx.now]);
  if (!used.length) throw new AuthError(401, "start_again", "Enter your variable password first.");
}

async function startAuthentication(ctx: Ctx, purpose: Purpose, userId: string | null) {
  const devices = userId ? await activeDevices(ctx, userId) : [];
  const options = await generateAuthenticationOptions({
    rpID: ctx.config.rpId,
    userVerification: "required",
    allowCredentials: devices.map((d) => ({ id: d.credentialId, transports: d.transports })),
  });
  await saveChallenge(ctx, options.challenge, purpose, userId);
  return options;
}

async function verifyPasskey(
  ctx: Ctx,
  response: AuthenticationResponseJSON,
  purpose: Purpose,
  userId: string | null
): Promise<Device> {
  const expectedChallenge = await consumeChallenge(ctx, response.response.clientDataJSON, purpose, userId);
  const [device] = await ctx.db.query<Device>(
    `select id, user_id as "userId", credential_id as "credentialId", public_key_cose as "publicKey",
            sign_count as "signCount", transports
     from registered_devices where credential_id = $1 and revoked_at is null`,
    [response.id]
  );
  if (!device || (userId && device.userId !== userId)) throw rejected();

  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge,
    expectedOrigin: ctx.config.origin,
    expectedRPID: ctx.config.rpId,
    requireUserVerification: true,
    credential: {
      id: device.credentialId,
      publicKey: new Uint8Array(device.publicKey),
      counter: Number(device.signCount),
      transports: device.transports,
    },
  }).catch(async (error: unknown) => {
    // A counter that goes backwards can mean the authenticator was cloned.
    const cloned = error instanceof Error && error.message.includes("counter value");
    await audit(ctx, device.userId, cloned ? "passkey.possible_clone" : "passkey.rejected", cloned ? "critical" : "warning");
    return null;
  });
  if (!result?.verified) throw rejected();

  await ctx.db.query("update registered_devices set sign_count = $2, last_used_at = $3, backed_up = $4 where id = $1", [
    device.id,
    result.authenticationInfo.newCounter,
    ctx.now,
    result.authenticationInfo.credentialBackedUp,
  ]);
  return device;
}

/** Step 2 after a variable password. */
export async function startSecondFactor(ctx: Ctx, ticket: string | undefined) {
  const { userId } = await requireTicket(ctx, ticket);
  return startAuthentication(ctx, "second_factor", userId);
}

export async function finishSecondFactor(ctx: Ctx, ticket: string | undefined, response: AuthenticationResponseJSON): Promise<string> {
  const { id, userId } = await requireTicket(ctx, ticket);
  const device = await verifyPasskey(ctx, response, "second_factor", userId);
  return ctx.db.transaction(async (tx) => {
    await consumeTicket(ctx, id, tx);
    await audit(ctx, userId, "login.succeeded", "info", { mode: "hybrid" }, tx);
    return createSession(ctx, userId, "hybrid", device.id, tx);
  });
}

/** Passkey on its own: possession of the device plus its fingerprint, face or PIN. */
export async function startPasskeyLogin(ctx: Ctx) {
  await limitByIp(ctx);
  return startAuthentication(ctx, "authentication", null);
}

export async function finishPasskeyLogin(ctx: Ctx, response: AuthenticationResponseJSON): Promise<string> {
  const device = await verifyPasskey(ctx, response, "authentication", null);
  await audit(ctx, device.userId, "login.succeeded", "info", { mode: "automatic" });
  return createSession(ctx, device.userId, "automatic", device.id);
}

export async function startStepUp(ctx: Ctx, session: Session) {
  return startAuthentication(ctx, "step_up", session.userId);
}

export async function finishStepUp(ctx: Ctx, session: Session, response: AuthenticationResponseJSON): Promise<void> {
  await verifyPasskey(ctx, response, "step_up", session.userId);
  await markVerified(ctx, session);
}

// ------------------------------------------------------------------ management

export async function renamePasskey(ctx: Ctx, session: Session, id: string, name: string): Promise<void> {
  const rows = await ctx.db.query(
    "update registered_devices set device_name = $3 where id = $1 and user_id = $2 and revoked_at is null returning id",
    [id, session.userId, name]
  );
  if (!rows.length) throw new AuthError(404, "not_found", "That passkey no longer exists.");
}

export async function revokePasskey(ctx: Ctx, session: Session, id: string): Promise<void> {
  requireRecentProof(ctx, session);
  await ctx.db.transaction(async (tx) => {
    const rows = await tx.query<{ name: string }>(
      `update registered_devices set revoked_at = $3
       where id = $1 and user_id = $2 and revoked_at is null returning device_name as name`,
      [id, session.userId, ctx.now]
    );
    if (!rows.length) throw new AuthError(404, "not_found", "That passkey no longer exists.");
    await tx.query(
      "update authentication_sessions set revoked_at = $3 where device_id = $1 and id <> $2 and revoked_at is null",
      [id, session.id, ctx.now]
    );
    await audit(ctx, session.userId, "passkey.removed", "warning", { name: rows[0]!.name }, tx);
  });
}

// -------------------------------------------------------------- recovery codes

async function replaceRecoveryCodes(ctx: Ctx, userId: string, db: Db): Promise<string[]> {
  await db.query(
    "update recovery_methods set revoked_at = $2 where user_id = $1 and method_type = 'recovery_code_set' and revoked_at is null",
    [userId, ctx.now]
  );
  const codes = Array.from({ length: RECOVERY_CODES }, newRecoveryCode);
  for (const [index, code] of codes.entries()) {
    await db.query(
      `insert into recovery_methods (user_id, method_type, label, secret_hash, remaining_uses)
       values ($1, 'recovery_code_set', $2, $3, 1)`,
      [userId, `Code ${index + 1}`, hashToken(normaliseRecoveryCode(code))]
    );
  }
  await audit(ctx, userId, "recovery.codes_created", "warning", {}, db);
  return codes;
}

export async function regenerateRecoveryCodes(ctx: Ctx, session: Session): Promise<string[]> {
  requireRecentProof(ctx, session);
  return ctx.db.transaction((tx) => replaceRecoveryCodes(ctx, session.userId, tx));
}

/** Replaces the passkey step when the device is lost. The variable password is still needed. */
export async function finishWithRecoveryCode(ctx: Ctx, ticket: string | undefined, code: string): Promise<string> {
  const { id, userId } = await requireTicket(ctx, ticket);
  const [tries] = await ctx.db.query<{ attempts: number }>(
    "update login_tickets set attempts = attempts + 1 where id = $1 returning attempts",
    [id]
  );
  if (tries!.attempts > TICKET_ATTEMPTS) throw new AuthError(429, "too_many_attempts", "Too many attempts. Start again.");

  const token = await ctx.db.transaction(async (tx) => {
    const used = await tx.query(
      `update recovery_methods set remaining_uses = 0
       where user_id = $1 and secret_hash = $2 and remaining_uses > 0 and revoked_at is null returning id`,
      [userId, hashToken(normaliseRecoveryCode(code))]
    );
    if (!used.length) return null;
    await consumeTicket(ctx, id, tx);
    await audit(ctx, userId, "recovery.code_used", "critical", {}, tx);
    return createSession(ctx, userId, "recovery", null, tx);
  });
  if (!token) {
    await audit(ctx, userId, "recovery.code_rejected", "warning");
    throw new AuthError(401, "wrong_code", "That recovery code is wrong or already used.");
  }
  return token;
}

