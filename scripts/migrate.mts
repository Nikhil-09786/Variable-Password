/** Applies new migrations to DATABASE_URL: npm run db:migrate */
import { migrate, openPostgres } from "../src/server/db";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Set DATABASE_URL first.");
  process.exit(1);
}
const db = await openPostgres(url);
try {
  const applied = await migrate(db);
  console.log(applied.length ? `Applied: ${applied.join(", ")}` : "Database is up to date.");
} finally {
  await db.close();
}
