// Copies the whole database to a new folder: npm run backup -- [folder]. Run it once a day, and keep the copies on another computer.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";
import { backup } from "./lib/backup.mjs";

if (existsSync(".env")) process.loadEnvFile(".env");
let uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  const note = path.join(path.resolve(process.env.DATA_DIR || path.join(".data", "mongo")), "port.txt");
  if (!existsSync(note)) { console.error("There is no database on this computer yet."); process.exit(1); }
  uri = `mongodb://127.0.0.1:${readFileSync(note, "utf8").trim()}/loadline?directConnection=true`;
}
const dir = path.resolve(process.argv[2] || path.join("backups", new Date().toISOString().slice(0, 16).replace(/[T:]/g, "-")));
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
try {
  const note = await backup(client.db(new URL(uri.replace(/^mongodb(\+srv)?:/, "http:").replace(/,[^/]*/, "")).pathname.slice(1) || "loadline"), dir);
  console.log(`${Object.values(note.collections).reduce((n, c) => n + c.records, 0)} records in ${Object.keys(note.collections).length} collections are saved in ${dir}`);
  console.log("This folder holds everything, including the data of every company. Keep it somewhere safe and private.");
} catch (e) { console.error(`The backup failed: ${e.message}`); process.exitCode = 1; } finally { await client.close(); }
