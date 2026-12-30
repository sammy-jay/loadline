import type { ChangeStream } from "mongodb";
import { getDb } from "@/db";
import type { Presence, Pulse } from "@/db/schema";

/** Someone with Loadline open. One entry for each tab. */
export type Someone = { tab: string; user: number; name: string; path: string; pop: string };
export type Changed = { rev: number; by: number | null; who: string; entity: string | null; id: number | null };
type Line = { companyId: number; say(event: "change" | "here", data: unknown): void };
type Room = { lines: Set<Line>; here: Map<string, Someone & { at: number }>; said: string; rev: number };

/** A tab that has not been heard from for this long has gone. */
const FRESH = 50000;
const rooms = () => ((globalThis as { __loadlineRooms?: Map<number, Room> }).__loadlineRooms ??= new Map());
const state = globalThis as { __loadlineHub?: { stream: ChangeStream | null; stopped: boolean; timers: ReturnType<typeof setInterval>[] } };

/** Pages of the owner's dashboard. They hear that something changed in any company, never what. */
const watchers = () => ((globalThis as { __loadlineWatchers?: Set<() => void> }).__loadlineWatchers ??= new Set());
const stir = () => { for (const w of watchers()) w(); };
export function watchAll(say: () => void) { start(); watchers().add(say); return () => void watchers().delete(say); }

const list = (r: Room): Someone[] => [...r.here.values()].filter((x) => Date.now() - x.at < FRESH).map(({ at: _, ...x }) => x).sort((a, b) => a.name.localeCompare(b.name) || a.tab.localeCompare(b.tab));
function sayHere(r: Room) {
  const now = list(r), text = JSON.stringify(now);
  if (text === r.said) return;
  r.said = text;
  for (const l of r.lines) l.say("here", now);
}
function heard(companyId: number, p: Pick<Pulse, "rev" | "by" | "who" | "entity" | "entityId">) {
  const r = rooms().get(companyId);
  if (!r || p.rev <= r.rev) return;
  r.rev = p.rev;
  for (const l of r.lines) l.say("change", { rev: p.rev, by: p.by, who: p.who, entity: p.entity, id: p.entityId } satisfies Changed);
}
const entry = (id: string, p: Omit<Presence, "id">) => ({ tab: id.split(":")[2], user: p.userId, name: p.name, path: p.path, pop: p.pop, at: +p.at });

/** Reads what the stream would have said. Done every ten seconds in case it missed something, and more often while there is none. */
async function catchUp() {
  const db = await getDb(), ids = [...rooms().keys()];
  if (!ids.length) return;
  const [pulses, people] = await Promise.all([db.pulse.find({ id: { $in: ids } }), db.presence.find({ companyId: { $in: ids } })]);
  for (const p of pulses) heard(p.id, p);
  for (const [id, r] of rooms()) { r.here = new Map(people.filter((p) => p.companyId === id).map((p) => [p.id, entry(p.id, p)])); sayHere(r); }
}
/** One stream from the database for this whole server. If it breaks, the changes are looked up every two seconds until it is back. */
async function listen() {
  const hub = state.__loadlineHub!;
  while (!hub.stopped) {
    let poll: ReturnType<typeof setInterval> | undefined;
    try {
      const db = await getDb();
      hub.stream = db.raw.watch([{ $match: { "ns.coll": { $in: ["pulse", "presence"] } } }], { fullDocument: "updateLookup" });
      for await (const e of hub.stream) {
        if (!("documentKey" in e) || !("ns" in e)) continue;
        const id = (e.documentKey as { _id: unknown })._id, doc = "fullDocument" in e ? (e.fullDocument as unknown as (Pulse & Presence) | null | undefined) : null;
        if ((e.ns as { coll: string }).coll === "pulse") { stir(); if (doc) heard(id as number, doc); continue; }
        // A tab says it is still there every twenty seconds. Only coming and going matters to the owner.
        if (e.operationType === "insert" || e.operationType === "delete") stir();
        const r = rooms().get(Number(String(id).split(":")[0]));
        if (!r) continue;
        if (doc) r.here.set(String(id), entry(String(id), doc)); else r.here.delete(String(id));
        sayHere(r);
      }
    } catch (e) { if (!hub.stopped) console.error("The live stream from the database stopped", (e as Error).message); }
    if (hub.stopped) return;
    poll = setInterval(() => { stir(); void catchUp().catch(() => {}); }, 2000);
    await new Promise((ok) => setTimeout(ok, 10000));
    clearInterval(poll);
  }
}
function start() {
  if (state.__loadlineHub) return;
  state.__loadlineHub = { stream: null, stopped: false, timers: [setInterval(() => void catchUp().catch(() => {}), 10000)] };
  void listen();
}
export async function stopHub() {
  const hub = state.__loadlineHub;
  if (!hub) return;
  hub.stopped = true; hub.timers.forEach(clearInterval); state.__loadlineHub = undefined; rooms().clear(); watchers().clear();
  await hub.stream?.close().catch(() => {});
}

/** Joins a company's room. Gives back where things stand, and how to leave. */
export async function join(line: Line) {
  start();
  let r = rooms().get(line.companyId);
  if (!r) rooms().set(line.companyId, (r = { lines: new Set(), here: new Map(), said: "", rev: -1 }));
  const room = r;
  // Joined before reading, so nothing falls between the two.
  room.lines.add(line);
  const db = await getDb(), [pulse, people] = await Promise.all([db.pulse.one({ id: line.companyId }), db.presence.find({ companyId: line.companyId })]);
  room.rev = Math.max(room.rev, pulse?.rev ?? 0);
  for (const p of people) room.here.set(p.id, entry(p.id, p));
  return { rev: room.rev, here: list(room), leave() { room.lines.delete(line); if (!room.lines.size && rooms().get(line.companyId) === room) rooms().delete(line.companyId); } };
}
