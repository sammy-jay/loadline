import { APP_NAME } from "@/lib/app";
import path from "node:path";
import { GridFSBucket, MongoClient, type ClientSession, type Db, type Document, type Filter, type UpdateFilter } from "mongodb";
import { tables, type Table, type TableName, type Tables } from "./schema";

export type Row<K extends TableName> = RowOf<K>;
type RowOf<K extends TableName> = Tables[K] extends Table<infer R, infer _> ? R : never;
type BlankOf<K extends TableName> = Tables[K] extends Table<infer _, infer B> ? B : never;
type Id<R> = R extends { id: infer I } ? I : never;
/** What has to be filled in for a new record. The rest gets its blank value. Numbered records get their number by themselves. */
export type New<K extends TableName> = Omit<RowOf<K>, "id" | BlankOf<K>> & Partial<Pick<RowOf<K>, BlankOf<K>>> & (Id<RowOf<K>> extends string ? { id: string } : { id?: number });
type Test<V> = V | { $gt?: V; $gte?: V; $lt?: V; $lte?: V; $ne?: V; $in?: readonly V[]; $nin?: readonly V[] } | (V extends (infer E)[] ? E | { $ne: E } : never);
export type Where<R> = { [F in keyof R]?: Test<R[F]> };
type Sort<R> = { [F in keyof R]?: 1 | -1 };
type Set<R> = Partial<Omit<R, "id">>;

export type Collection<K extends TableName, R = RowOf<K>> = {
  find(where: Where<R>, opts?: { sort?: Sort<R>; limit?: number; without?: (keyof R)[] }): Promise<R[]>;
  one(where: Where<R>, sort?: Sort<R>): Promise<R | null>;
  count(where: Where<R>): Promise<number>;
  add(row: New<K>): Promise<R>;
  addAll(rows: New<K>[]): Promise<R[]>;
  /** Changes every record that matches and says how many there were. */
  set(where: Where<R>, to: Set<R>): Promise<number>;
  /** Changes one record and gives it back, or null when none matched. Two callers never both get it. */
  take(where: Where<R>, to: Set<R>, inc?: { [F in keyof R]?: number }): Promise<R | null>;
  /** Changes the record that matches, or adds it. */
  put(where: Where<R>, to: Set<R>, inc?: { [F in keyof R]?: number }): Promise<R>;
  /** Adds a value to a list, once. Says whether it was new. */
  mark(where: Where<R>, field: keyof R, value: unknown): Promise<boolean>;
  remove(where: Where<R>): Promise<number>;
};
export type DB = { [K in TableName]: Collection<K> } & {
  /** All of it happens, or none of it. It can run more than once when someone else got there first, so only touch the database inside. */
  transaction<T>(run: (tx: DB) => Promise<T>): Promise<T>;
  raw: Db;
};

const inside = (x: object): Document => { const { id, ...rest } = x as { id?: unknown }; return id === undefined ? rest : { _id: id, ...rest }; };
/** A blank in a search would match everything, so it stops there and then. */
const strict = (x: object) => { for (const [k, v] of Object.entries(x)) if (v === undefined) throw new Error(`Nothing to look for in "${k}"`); return x; };
const clean = (x: object): Document => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined));

function collection(raw: Db, name: TableName, session?: ClientSession): Collection<TableName, Document> {
  const col = raw.collection<Document>(name), { blank } = tables[name] as Table<Document>, at = { session };
  // Blank lists and objects are copied, so no two records share one.
  const out = (d: Document): Document => { const { _id, ...rest } = d; return { id: _id, ...structuredClone(blank), ...rest }; };
  const numbers = async (n: number) => {
    // Outside the transaction on purpose: a gap in the numbers is harmless, waiting for another company is not.
    const c = await raw.collection<{ _id: string; n: number }>("counters").findOneAndUpdate({ _id: name }, { $inc: { n } }, { upsert: true, returnDocument: "after" });
    return c!.n - n + 1;
  };
  const f = (w: object) => inside(strict(w)) as Filter<Document>;
  const many = async (rows: object[]) => {
    if (!rows.length) return [];
    const fresh = rows.filter((r) => (r as { id?: unknown }).id === undefined).length;
    let next = fresh ? await numbers(fresh) : 0;
    const docs = rows.map((r) => { const { id, ...x } = clean(r); return { _id: id ?? next++, ...structuredClone(blank), ...x }; });
    await col.insertMany(docs, at);
    return docs.map(out);
  };
  const change = (to: object, inc?: object): UpdateFilter<Document> => { const set = clean(to); delete set.id; return { ...(Object.keys(set).length ? { $set: set } : {}), ...(inc ? { $inc: inc } : {}) } as UpdateFilter<Document>; };
  return {
    async find(w, o = {}) {
      let c = col.find(f(w), at);
      if (o.sort) c = c.sort(inside(o.sort) as Record<string, 1 | -1>);
      if (o.limit) c = c.limit(o.limit);
      if (o.without) c = c.project(Object.fromEntries(o.without.map((k) => [k, 0])));
      return (await c.toArray()).map(out);
    },
    async one(w, sort) { const d = await col.findOne(f(w), { ...at, ...(sort ? { sort: inside(sort) as Record<string, 1 | -1> } : {}) }); return d && out(d); },
    count: (w) => col.countDocuments(f(w), at),
    async add(row) { return (await many([row]))[0]; },
    addAll: many,
    async set(w, to) { const by = change(to); return Object.keys(by).length ? (await col.updateMany(f(w), by, at)).matchedCount : 0; },
    async take(w, to, inc) { const d = await col.findOneAndUpdate(f(w), change(to, inc), { ...at, returnDocument: "after" }); return d && out(d); },
    async put(w, to, inc) {
      const by = change(to, inc), id = (w as { id?: unknown }).id ?? (await col.findOne(f(w), { ...at, projection: { _id: 1 } }))?._id ?? (await numbers(1));
      const start = structuredClone(blank) as Document;
      for (const k of [...Object.keys(by.$set ?? {}), ...Object.keys(inc ?? {}), ...Object.keys(w)]) delete start[k];
      const d = await col.findOneAndUpdate(f(w), { ...by, $setOnInsert: { ...start, ...((w as { id?: unknown }).id === undefined ? { _id: id } : {}) } }, { ...at, upsert: true, returnDocument: "after" });
      return out(d!);
    },
    async mark(w, field, value) { return (await col.updateOne({ $and: [f(w), { [field]: { $ne: value } }] } as Filter<Document>, { $addToSet: { [field]: value } } as Document, at)).modifiedCount === 1; },
    async remove(w) { return (await col.deleteMany(f(w), at)).deletedCount; },
  } as Collection<TableName, Document>;
}

function wrap(client: MongoClient, raw: Db, session?: ClientSession): DB {
  const db = Object.fromEntries((Object.keys(tables) as TableName[]).map((k) => [k, collection(raw, k, session)])) as unknown as DB;
  db.raw = raw;
  db.transaction = (run) => session ? run(db) : client.withSession((s) => s.withTransaction(() => run(wrap(client, raw, s)), { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" }, readPreference: "primary" }));
  return db;
}

async function open(): Promise<DB> {
  let uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    const { startLocal } = await import("./local");
    uri = (await startLocal(process.env.DATA_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), ".data", "mongo"))).uri;
  }
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 30, ignoreUndefined: true, promoteBuffers: true });
  try {
    await client.connect();
    // Without a name in the address, MongoDB would use one called "test".
    const raw = client.db(/^mongodb(?:\+srv)?:\/\/[^/]+\/[^?]/.test(uri) ? undefined : "loadline");
    const hello = await raw.admin().command({ hello: 1 });
    if (!hello.setName && hello.msg !== "isdbgrid") throw new Error(`This MongoDB runs as a single server. ${APP_NAME} needs a replica set, which every MongoDB Atlas database already is.`);
    await Promise.all((Object.entries(tables) as [TableName, Table<Document>][]).map(async ([name, t]) => {
      if (t.indexes.length) await raw.collection(name).createIndexes(t.indexes.map((i) => ({ key: i.on, ...(i.unique ? { unique: true } : {}), ...(i.expires !== undefined ? { expireAfterSeconds: i.expires } : {}) })));
      else await raw.createCollection(name).catch((e) => { if (e.code !== 48) throw e; });
    }));
    return wrap(client, raw);
  } catch (e) { await client.close().catch(() => {}); throw e; }
}

const store = globalThis as unknown as { __loadlineDb?: Promise<DB> };
/** One connection for the whole server, opened on first use. */
export function getDb(): Promise<DB> {
  store.__loadlineDb ??= open().catch((e) => { store.__loadlineDb = undefined; throw e; });
  return store.__loadlineDb;
}
/** Uploaded files live in the database too, so one backup holds everything. */
export const uploads = (db: DB) => new GridFSBucket(db.raw, { bucketName: "uploads" });
