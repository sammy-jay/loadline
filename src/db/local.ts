import { APP_NAME } from "../lib/app";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { MongoClient } from "mongodb";

/** Works on every computer we tried, and is still supported by MongoDB. */
const VERSION = "7.0.14";
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const freePort = () => new Promise<number>((ok, no) => { const s = createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const { port } = s.address() as { port: number }; s.close(() => ok(port)); }); });
const address = (port: number) => `mongodb://127.0.0.1:${port}/loadline?directConnection=true`;

/** The folder a MongoDB on this port keeps its data in, or null when nothing answers. */
async function folderAt(port: number) {
  const c = new MongoClient(address(port), { serverSelectionTimeoutMS: 700 });
  try { return path.resolve(/*turbopackIgnore: true*/ (await c.db("admin").command({ getCmdLineOpts: 1 })).parsed?.storage?.dbPath ?? "?"); } catch { return null; } finally { await c.close().catch(() => {}); }
}

/**
 * Runs a MongoDB on this computer, for when MONGODB_URI is empty. Nothing has to be installed: the program is downloaded once.
 * It is a replica set of one, because changes that touch several records need that.
 */
export async function startLocal(dir: string): Promise<{ uri: string; stop(): Promise<void> }> {
  const data = path.resolve(/*turbopackIgnore: true*/ dir), note = path.join(data, "port.txt");
  mkdirSync(data, { recursive: true });
  // The set remembers its own address, so a folder keeps the port it started with.
  const port = existsSync(note) ? Number(readFileSync(note, "utf8")) : await freePort();
  const there = await folderAt(port);
  if (there === data) return { uri: address(port), stop: async () => {} };
  if (there) throw new Error(`Another MongoDB already uses port ${port}. Stop it, then start ${APP_NAME} again.`);

  const { MongoBinary } = await import("mongodb-memory-server-core");
  const program = await MongoBinary.getPath({ version: VERSION });
  const child = spawn(program, ["--dbpath", data, "--port", String(port), "--bind_ip", "127.0.0.1", "--replSet", "loadline", "--wiredTigerCacheSizeGB", "0.5", "--logpath", path.join(data, "mongod.log"), "--quiet"], { stdio: "ignore", windowsHide: true });
  let ended: string | null = null;
  child.once("error", (e) => { ended = e.message; });
  child.once("exit", (code) => { ended = `it stopped with code ${code}`; });
  const kill = () => { child.kill(); };
  process.once("exit", kill);

  try {
    // A client that failed to connect once cannot be used again, so every try gets its own.
    for (let n = 0, ready = false; !ready; n++) {
      if (ended) throw new Error(`The MongoDB on this computer did not start: ${ended}. ${path.join(data, "mongod.log")} says why.`);
      if (n > 200) throw new Error("The MongoDB on this computer took too long to start");
      const c = new MongoClient(address(port), { serverSelectionTimeoutMS: 500 });
      try {
        const admin = c.db("admin"), hello = await admin.command({ hello: 1 });
        ready = !!hello.isWritablePrimary;
        if (!hello.setName) await admin.command({ replSetInitiate: { _id: "loadline", members: [{ _id: 0, host: `127.0.0.1:${port}` }] } });
      } catch { /* not up yet */ } finally { await c.close().catch(() => {}); }
      if (!ready) await wait(100);
    }
  } catch (e) { kill(); throw e; }
  writeFileSync(note, String(port));
  return {
    uri: address(port),
    async stop() {
      process.off("exit", kill);
      const x = new MongoClient(address(port), { serverSelectionTimeoutMS: 1000 });
      const gone = new Promise((ok) => child.once("exit", ok));
      await x.db("admin").command({ shutdown: 1, force: true }).catch(() => {});
      await x.close().catch(() => {});
      await Promise.race([gone, wait(5000).then(kill)]);
    },
  };
}
