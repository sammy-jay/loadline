// Takes a whole database out to a folder and puts it back. Every record keeps its exact type, and uploaded files come along.
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, readFileSync, writeFileSync } from "node:fs";
import { mkdir, readdir } from "node:fs/promises";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { createGunzip, createGzip } from "node:zlib";
import path from "node:path";
import { BSON } from "mongodb";

const { EJSON } = BSON;
const NOTE = "backup.json";

/** Writes each collection to its own file, and a note of how many records it holds and what they add up to. */
export async function backup(db, dir) {
  await mkdir(dir, { recursive: true });
  if ((await readdir(dir)).length) throw new Error(`${dir} is not empty. Use a new folder for every backup.`);
  const names = (await db.listCollections({ type: "collection" }).toArray()).map((c) => c.name).filter((n) => !n.startsWith("system.")).sort(), note = { made: new Date().toISOString(), collections: {} };
  for (const name of names) {
    const hash = createHash("sha256"), zip = createGzip(), out = createWriteStream(path.join(dir, `${encodeURIComponent(name)}.jsonl.gz`));
    const done = once(out, "finish");
    zip.pipe(out);
    let n = 0;
    for await (const row of db.collection(name).find({}, { sort: { _id: 1 } })) {
      const line = `${EJSON.stringify(row, { relaxed: false })}\n`;
      hash.update(line); n++;
      if (!zip.write(line)) await once(zip, "drain");
    }
    zip.end(); await done;
    note.collections[name] = { records: n, sum: hash.digest("hex") };
  }
  // Written last, so a backup that was cut off has no note and is never taken for a whole one.
  writeFileSync(path.join(dir, NOTE), JSON.stringify(note, null, 2));
  return note;
}

/** Puts a backup into an empty database, and checks that every record arrived as it was. */
export async function restore(db, dir) {
  let note;
  try { note = JSON.parse(readFileSync(path.join(dir, NOTE), "utf8")); } catch { throw new Error(`${dir} is not a complete backup`); }
  for (const c of await db.listCollections({ type: "collection" }).toArray()) if (await db.collection(c.name).findOne({})) throw new Error(`The database ${db.databaseName} already holds records. A backup only goes into an empty one.`);
  for (const [name, want] of Object.entries(note.collections)) {
    const hash = createHash("sha256"), to = db.collection(name);
    let n = 0, some = [], size = 0;
    const send = async () => { if (some.length) await to.insertMany(some); some = []; size = 0; };
    for await (const line of createInterface({ input: createReadStream(path.join(dir, `${encodeURIComponent(name)}.jsonl.gz`)).pipe(createGunzip()), crlfDelay: Infinity })) {
      if (!line) continue;
      hash.update(`${line}\n`); n++;
      some.push(EJSON.parse(line, { relaxed: false })); size += line.length;
      if (some.length >= 500 || size > 8e6) await send();
    }
    await send();
    if (n !== want.records || hash.digest("hex") !== want.sum) throw new Error(`${name} does not match what was backed up. Do not use this copy.`);
    if ((await to.countDocuments()) !== want.records) throw new Error(`Not every record of ${name} arrived`);
  }
  return note;
}
