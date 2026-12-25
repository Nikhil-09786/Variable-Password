import type { BreachCheck } from "./breach";
import type { AuthConfig } from "./config";
import { keyedHash } from "./crypto";
import type { Db } from "./db";
import { AuthError } from "./errors";

/** What every operation needs to know about the current request. */
export interface Ctx {
  db: Db;
  config: AuthConfig;
  now: Date;
  ip: string | null;
  userAgent: string | null;
  checkBreach: BreachCheck;
}

export const minutesFrom = (date: Date, minutes: number) => new Date(date.getTime() + minutes * 60_000);

type Severity = "info" | "warning" | "critical";

export async function audit(
  ctx: Ctx,
  userId: string | null,
  event: string,
  severity: Severity = "info",
  metadata: Record<string, unknown> = {},
  db: Db = ctx.db
): Promise<void> {
  await db.query(
    `insert into audit_logs (user_id, event_type, severity, actor_ip_hash, metadata, created_at)
     values ($1, $2, $3, $4, $5::jsonb, $6)`,
    [userId, event, severity, ctx.ip && keyedHash(ctx.ip, ctx.config.pepper), JSON.stringify(metadata), ctx.now]
  );
}

const WINDOW_MINUTES = 10;
export const ACCOUNT_LIMIT = 5;
export const IP_LIMIT = 40;

/**
 * Counts an attempt BEFORE it is checked, in one statement, so a burst of
 * parallel guesses cannot slip past the limit.
 */
async function countAttempt(ctx: Ctx, bucket: string, limit: number): Promise<void> {
  const [row] = await ctx.db.query<{ attempts: number }>(
    `insert into auth_throttle as t (bucket, attempts, window_ends_at) values ($1, 1, $2)
     on conflict (bucket) do update set
       attempts = case when t.window_ends_at <= $3 then 1 else t.attempts + 1 end,
       window_ends_at = case when t.window_ends_at <= $3 then excluded.window_ends_at else t.window_ends_at end
     returning attempts`,
    [bucket, minutesFrom(ctx.now, WINDOW_MINUTES), ctx.now]
  );
  if (row!.attempts > limit) {
    throw new AuthError(429, "too_many_attempts", `Too many attempts. Try again in ${WINDOW_MINUTES} minutes.`);
  }
}

const accountBucket = (ctx: Ctx, account: string) => `account:${keyedHash(account.toLowerCase(), ctx.config.pepper)}`;

export const limitByAccount = (ctx: Ctx, account: string) =>
  countAttempt(ctx, accountBucket(ctx, account), ACCOUNT_LIMIT);

export async function limitByIp(ctx: Ctx): Promise<void> {
  if (ctx.ip) await countAttempt(ctx, `ip:${keyedHash(ctx.ip, ctx.config.pepper)}`, IP_LIMIT);
}

/** Deletes short-lived rows that expired over a day ago. Runs after a correct sign-in. */
export async function removeExpired(ctx: Ctx): Promise<void> {
  const dayAgo = minutesFrom(ctx.now, -1440);
  await ctx.db.query("delete from authentication_challenges where expires_at < $1", [dayAgo]);
  await ctx.db.query("delete from login_tickets where expires_at < $1", [dayAgo]);
  await ctx.db.query("delete from authorization_codes where expires_at < $1", [dayAgo]);
  await ctx.db.query("delete from auth_throttle where window_ends_at < $1", [dayAgo]);
}

export async function clearAccountLimit(ctx: Ctx, account: string): Promise<void> {
  await ctx.db.query("delete from auth_throttle where bucket = $1", [accountBucket(ctx, account)]);
}
