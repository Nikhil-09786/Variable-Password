import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

export type Row = Record<string, unknown>;

export interface Db {
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Runs every query in `work` in one transaction. */
  transaction<T>(work: (tx: Db) => Promise<T>): Promise<T>;
  /** Runs a multi-statement script. */
  script(sql: string): Promise<void>;
  close(): Promise<void>;
}

/** PostgreSQL inside this process: zero setup for development and tests. */
export async function openEmbedded(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { pgcrypto } = await import("@electric-sql/pglite/contrib/pgcrypto");
  if (dataDir) {
    const { mkdir } = await import("node:fs/promises");
    await mkdir(path.dirname(dataDir), { recursive: true });
  }
  const lite = await PGlite.create({ dataDir, extensions: { pgcrypto } });

  type Runner = Pick<typeof lite, "query" | "exec">;
  const wrap = (runner: Runner, transaction: Db["transaction"]): Db => ({
    query: async <T>(sql: string, params: unknown[] = []) => (await runner.query<T>(sql, params)).rows,
    script: async (sql) => void (await runner.exec(sql)),
    transaction,
    close: () => lite.close(),
  });
  const nested: Db["transaction"] = () => Promise.reject(new Error("Nested transactions are not supported."));
  return wrap(lite, (work) => lite.transaction((tx) => work(wrap(tx as unknown as Runner, nested))));
}

/** A real PostgreSQL server: Supabase, Neon, RDS or your own. */
export async function openPostgres(connectionString: string): Promise<Db> {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString, max: 5 });
  const nested: Db["transaction"] = () => Promise.reject(new Error("Nested transactions are not supported."));
  return {
    query: async <T>(sql: string, params: unknown[] = []) => (await pool.query(sql, params)).rows as T[],
    script: async (sql) => void (await pool.query(sql)),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const result = await work({
          query: async <T>(sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows as T[],
          script: async (sql) => void (await client.query(sql)),
          transaction: nested,
          close: async () => {},
        });
        await client.query("commit");
        return result;
      } catch (error) {
        await client.query("rollback");
        throw error;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

/** Applies each file in supabase/migrations once, in order. Returns the new ones. */
export async function migrate(db: Db, root = process.cwd()): Promise<string[]> {
  await db.query(
    "create table if not exists public.uvas_migrations (name text primary key, applied_at timestamptz not null default now())"
  );
  await db.query("alter table public.uvas_migrations enable row level security");
  const [supabase] = await db.query("select 1 from information_schema.tables where table_schema = 'auth' and table_name = 'users'");
  if (!supabase) await db.script(await readFile(path.join(root, "db/plain-postgres.sql"), "utf8"));

  const folder = path.join(root, "supabase/migrations");
  const done = new Set((await db.query<{ name: string }>("select name from public.uvas_migrations")).map((r) => r.name));
  const applied: string[] = [];
  for (const name of (await readdir(folder)).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    const sql = await readFile(path.join(folder, name), "utf8");
    await db.transaction(async (tx) => {
      await tx.script(sql);
      await tx.query("insert into public.uvas_migrations (name) values ($1)", [name]);
    });
    applied.push(name);
  }
  return applied;
}
