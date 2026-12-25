import { loadConfig, type AuthConfig } from "./config";
import { migrate, openEmbedded, openPostgres, type Db } from "./db";

interface Runtime {
  db: Db;
  config: AuthConfig;
}

// Kept on globalThis so development hot reloads reuse the open database.
const store = globalThis as typeof globalThis & { uvasRuntime?: Promise<Runtime> };

async function start(): Promise<Runtime> {
  const config = loadConfig();
  if (process.env.DATABASE_URL) return { config, db: await openPostgres(process.env.DATABASE_URL) };
  if (process.env.NODE_ENV === "production" && process.env.UVAS_EMBEDDED_DB !== "1") {
    throw new Error("DATABASE_URL is required in production. Run `npm run db:migrate` first.");
  }
  const db = await openEmbedded(".data/uvas");
  await migrate(db);
  return { config, db };
}

export function runtime(): Promise<Runtime> {
  store.uvasRuntime ??= start().catch((error) => {
    store.uvasRuntime = undefined;
    throw error;
  });
  return store.uvasRuntime;
}
