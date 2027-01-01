// Puts a backup into an empty database: RESTORE_URI=mongodb... npm run restore -- <folder>
// It never uses MONGODB_URI, so the database the app runs on cannot be overwritten by mistake.
import path from "node:path";
import { MongoClient } from "mongodb";
import { restore } from "./lib/backup.mjs";

const uri = process.env.RESTORE_URI?.trim(), dir = process.argv[2];
if (!uri || !dir) { console.error("Set RESTORE_URI to an empty database and name the folder of the backup."); process.exit(1); }
const name = new URL(uri.replace(/^mongodb(\+srv)?:/, "http:").replace(/,[^/]*/, "")).pathname.slice(1);
if (!name) { console.error("RESTORE_URI needs the name of a database at the end, such as /restored."); process.exit(1); }
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 });
try {
  const note = await restore(client.db(name), path.resolve(dir));
  console.log(`The backup of ${note.made} is in ${name}, and every record was checked. Point MONGODB_URI at it and start the app.`);
} catch (e) { console.error(`The restore failed: ${e.message}`); process.exitCode = 1; } finally { await client.close(); }
