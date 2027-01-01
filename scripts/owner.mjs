// Makes a link that gives someone an owner account, or a new password for one. Whoever can run this on the server is trusted.
//   npm run owner                    the first owner
//   npm run owner -- me@example.com  another owner, or a new password for an owner who already exists
//   npm run owner -- me@example.com new-phone  the same, and a new phone for the second sign-in step
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";

if (existsSync(".env")) process.loadEnvFile(".env");
const email = process.argv[2]?.trim().toLowerCase(), newPhone = process.argv[3] === "new-phone", cloud = process.env.MONGODB_URI?.trim();
const stop = (text) => { console.error(text); process.exit(1); };
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) stop(`"${email}" is not an email address.`);
let uri = cloud;
if (!uri) {
  const note = path.resolve(process.env.DATA_DIR || path.join(".data", "mongo"), "port.txt");
  if (!existsSync(note)) stop("There is no database yet. Start the app first, then run this again.");
  uri = `mongodb://127.0.0.1:${readFileSync(note, "utf8").trim()}/loadline?directConnection=true`;
}
const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
try { await client.connect(); } catch { stop(cloud ? "The database did not answer. Check MONGODB_URI and that this computer may connect to it." : "The database is not running. Start the app first, then run this again."); }
try {
  const db = client.db(/^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]/.test(uri) ? undefined : "loadline"), owners = await db.collection("owners").find({}, { projection: { name: 1, email: 1 } }).toArray();
  const had = email && owners.find((o) => o.email === email);
  if (newPhone && !had) stop("No owner has this address.");
  if (!email && owners.length) {
    console.log(`Owners already: ${owners.map((o) => `${o.name} <${o.email}>`).join(", ")}\n\nAdd an email address to this command for a new password or another owner:\n  npm run owner -- ${owners[0].email}`);
  } else {
    const token = randomBytes(32).toString("base64url"), minutes = 60;
    await db.collection("ownerLinks").insertOne({ _id: createHash("sha256").update(token).digest("hex"), ownerId: had ? had._id : null, name: had ? had.name : "", email: email ?? "", expiresAt: new Date(Date.now() + minutes * 60000), usedAt: null, newPhone: !!had && newPhone });
    console.log(`${had ? `A new password${newPhone ? " and a new phone" : ""} for ${had.name}` : "A new owner account"}. Open this link within an hour. It works once:\n\n  ${(process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "")}/owner/start/${token}\n`);
  }
} finally { await client.close(); }
