// Starts again with an empty database on this computer. Never touches a database in the cloud.
import { rm } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createConnection } from "node:net";

if (existsSync(".env")) process.loadEnvFile(".env");
if (process.env.MONGODB_URI) {
  console.error("MONGODB_URI is set, so your data is not on this computer. This script will not touch that database.");
  process.exit(1);
}
const dir = path.resolve(process.env.DATA_DIR || path.join(".data", "mongo")), note = path.join(dir, "port.txt");
if (!existsSync(dir)) { console.log("There is no local database yet."); process.exit(0); }
if (!existsSync(path.join(dir, "WiredTiger"))) { console.error(`${dir} does not look like a database, so nothing was removed.`); process.exit(1); }
const busy = existsSync(note) && (await new Promise((ok) => { const s = createConnection({ host: "127.0.0.1", port: Number(readFileSync(note, "utf8")) }); s.once("connect", () => { s.destroy(); ok(true); }); s.once("error", () => ok(false)); }));
if (busy) { console.error("Loadline is running. Stop it first, then run this again."); process.exit(1); }
await rm(dir, { recursive: true });
console.log("The local database was removed. Start Loadline to begin with an empty one.");
