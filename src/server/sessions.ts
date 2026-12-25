import { audit, minutesFrom, type Ctx } from "./context";
import { hashToken, newToken } from "./crypto";
import type { Db } from "./db";
import { AuthError } from "./errors";

export const SESSION_HOURS = 12;
const RECENT_MINUTES = 10;

export type AuthMode = "manual" | "automatic" | "hybrid" | "recovery";

export interface Session {
  id: string;
  userId: string;
  username: string;
  mode: AuthMode;
  verifiedAt: Date;
}

export async function createSession(
  ctx: Ctx,
  userId: string,
  mode: AuthMode,
  deviceId: string | null = null,
  db: Db = ctx.db
): Promise<string> {
  const token = newToken();
  await db.query(
    `insert into authentication_sessions
       (user_id, device_id, session_token_hash, auth_mode, user_agent, expires_at, created_at, verified_at)
     values ($1, $2, $3, $4, $5, $6, $7, $7)`,
    [userId, deviceId, hashToken(token), mode, ctx.userAgent?.slice(0, 300) ?? null, minutesFrom(ctx.now, SESSION_HOURS * 60), ctx.now]
  );
  return token;
}

export async function requireSession(ctx: Ctx, token: string | undefined): Promise<Session> {
  if (token) {
    const [row] = await ctx.db.query<Session>(
      `select s.id, s.user_id as "userId", p.username, s.auth_mode as mode, s.verified_at as "verifiedAt"
       from authentication_sessions s join profiles p on p.id = s.user_id
       where s.session_token_hash = $1 and s.revoked_at is null and s.expires_at > $2`,
      [hashToken(token), ctx.now]
    );
    if (row) return row;
  }
  throw new AuthError(401, "signed_out", "Please sign in.");
}

/** A stolen, idle session must not be enough to change how the account is protected. */
export function requireRecentProof(ctx: Ctx, session: Session): void {
  if (minutesFrom(session.verifiedAt, RECENT_MINUTES) < ctx.now) {
    throw new AuthError(403, "confirm_identity", "Confirm it's you to continue.");
  }
}

export async function markVerified(ctx: Ctx, session: Session): Promise<void> {
  await ctx.db.query("update authentication_sessions set verified_at = $2 where id = $1", [session.id, ctx.now]);
}

export async function signOut(ctx: Ctx, session: Session): Promise<void> {
  await ctx.db.query("update authentication_sessions set revoked_at = $2 where id = $1", [session.id, ctx.now]);
  await audit(ctx, session.userId, "session.signed_out");
}

export async function revokeSession(ctx: Ctx, session: Session, id: string): Promise<void> {
  const revoked = await ctx.db.query(
    `update authentication_sessions set revoked_at = $3
     where id = $1 and user_id = $2 and revoked_at is null returning id`,
    [id, session.userId, ctx.now]
  );
  if (!revoked.length) throw new AuthError(404, "not_found", "That session has already ended.");
  await audit(ctx, session.userId, "session.revoked");
}

export async function revokeOtherSessions(ctx: Ctx, session: Session, db: Db = ctx.db): Promise<void> {
  await db.query(
    "update authentication_sessions set revoked_at = $3 where user_id = $1 and id <> $2 and revoked_at is null",
    [session.userId, session.id, ctx.now]
  );
}
