import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;
const store = globalThis as unknown as { __loadline?: Promise<DB> };

async function open(): Promise<DB> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  let db: DB;
  if (process.env.DATABASE_URL) {
    const { drizzle } = await import("drizzle-orm/postgres-js");
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    const postgres = (await import("postgres")).default;
    const client = drizzle(postgres(process.env.DATABASE_URL, { max: 10 }), { schema });
    await migrate(client, { migrationsFolder });
    db = client as unknown as DB;
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    const { mkdirSync } = await import("node:fs");
    const dir = process.env.DATA_DIR || path.join(process.cwd(), ".data", "pg");
    if (dir !== "memory://") mkdirSync(dir, { recursive: true });
    const client = drizzle(new PGlite(dir), { schema });
    await migrate(client, { migrationsFolder });
    db = client as unknown as DB;
  }
  if (process.env.DEMO_DATA) {
    const { seedDemo } = await import("./seed");
    await seedDemo(db);
  }
  return db;
}

/** One connection for the whole server, opened on first use. */
export function getDb(): Promise<DB> {
  store.__loadline ??= open().catch((e) => { store.__loadline = undefined; throw e; });
  return store.__loadline;
}
export { schema };
