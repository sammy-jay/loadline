import { afterAll, beforeAll, expect, it } from "vitest";
import { sample } from "./setup";
import { join, stopHub, type Someone } from "@/lib/hub";
import { pack, unpack } from "@/lib/pack";
import { dropKept, fetchKept, keep } from "@/lib/storage";
import { readView, views, type ViewName } from "@/data/views";
import { once } from "@/lib/once";
import { can } from "@/lib/roles";

let x: Awaited<ReturnType<typeof sample>>;
beforeAll(async () => { x = await sample(); });
afterAll(stopHub);
const until = async (ok: () => boolean) => { for (let n = 0; !ok(); n++) { if (n > 200) throw new Error("It never came"); await new Promise((r) => setTimeout(r, 25)); } };

it("says what changed and who is here to everyone in the company, and to nobody else", async () => {
  const heard: [string, unknown][] = [], other: unknown[] = [];
  const room = await join({ companyId: 1, say: (e, d) => heard.push([e, d]) }), far = await join({ companyId: 2, say: (_, d) => other.push(d) });
  expect(room.here).toEqual([]);
  const s = await x.stock("Barite", "Onne yard"), more = { id: s.id, quantity: 1, to: "The crew" };
  await x.act("dayo", "stock.issue", more);
  await until(() => heard.length === 1);
  await x.act("sola", "stock.issue", { id: s.id, quantity: 1, to: "The crew" });
  await until(() => heard.length === 2);
  expect(heard[1][1]).toMatchObject({ rev: room.rev + 2, who: "Sola Hart", entity: "stock", id: s.id });
  await x.db.presence.put({ id: "1:4:tab-one-1" }, { companyId: 1, userId: 4, name: "Sola Hart", path: "/inventory", pop: "count:1:", at: new Date() });
  await until(() => heard.some(([e, d]) => e === "here" && (d as Someone[]).length === 1));
  await x.db.presence.remove({ id: "1:4:tab-one-1" });
  await until(() => heard.at(-1)![0] === "here" && (heard.at(-1)![1] as Someone[]).length === 0);
  expect(other).toEqual([]);
  room.leave(); far.leave();
});
it("reads every page the same way through the page and through the address", async () => {
  const s = await x.as("tari"), ids: Partial<Record<ViewName, string>> = { backload: String((await x.db.backloads.one({}))!.id), contractor: String((await x.db.contractors.one({}))!.id), file: String((await x.db.files.one({}))!.id), bill: String((await x.db.invoices.one({}))!.id) };
  for (const name of Object.keys(views) as ViewName[]) {
    if (name === "overview") continue; // It reads a cookie, so it only works inside a request.
    const seen = await once(() => readView(s, name, { id: ids[name] }));
    expect(seen, name).not.toBeNull();
    expect(pack(unpack(pack(seen))), name).toBe(pack(seen));
  }
  expect(await readView(s, "backload", { id: "999999" })).toBeNull();
  expect(can("Field", views.charges.need!, "View")).toBe(false);
});
it("keeps money out of what the field sees", async () => {
  const ebi = await x.as("ebi"), con = (await x.db.contractors.one({}))!;
  const seen = (await once(() => readView(ebi, "contractor", { id: String(con.id) })))!.data;
  expect(seen.c).toMatchObject({ invoices: [], balance: 0, contractValue: 0 });
  expect((await once(() => readView(ebi, "settings", {})))!.data).toMatchObject({ post: null, seeMoney: false });
});
it("keeps uploads in the database, byte for byte", async () => {
  const data = new Uint8Array(700000).map((_, n) => (n * 31) % 251), key = await keep(1, data);
  expect(Buffer.compare(await fetchKept(key), Buffer.from(data))).toBe(0);
  await dropKept(key);
  await expect(fetchKept(key)).rejects.toThrow();
});
