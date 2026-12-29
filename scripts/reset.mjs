// Starts again with an empty database. The sample company comes back on the next start when DEMO_DATA is set.
import { rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");
if (process.env.DATABASE_URL) {
  console.error("DATABASE_URL is set, so this script will not touch that database. Drop and create it yourself.");
  process.exit(1);
}
const dir = path.resolve(process.env.DATA_DIR || path.join(".data", "pg"));
if (!existsSync(dir)) { console.log("There is no local database yet."); process.exit(0); }
if (!existsSync(path.join(dir, "PG_VERSION"))) { console.error(`${dir} does not look like a database, so nothing was removed.`); process.exit(1); }
try { await rm(dir, { recursive: true }); } catch (e) { console.error(`Stop the app first, then run this again. (${e.code})`); process.exit(1); }
console.log("The local database was removed. Start the app to create it again.");
