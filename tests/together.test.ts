import { beforeAll, describe, expect, it } from "vitest";
import { sample } from "./setup";
import type { Clash } from "@/lib/same";
import { Refuse, run } from "@/actions";

let x: Awaited<ReturnType<typeof sample>>;
beforeAll(async () => { x = await sample(); });

describe("two people on the same record", () => {
  it("keeps both changes when they touched different fields", async () => {
    const s = await x.stock("Barite", "Onne yard"), was = { name: s.name, serial: s.serial, unit: s.unit, minimum: s.minimum };
    await x.act("sola", "stock.edit", { id: s.id, ...was, serial: "NEW-1" }, { was });
    await x.act("dayo", "stock.edit", { id: s.id, ...was, minimum: 900 }, { was });
    expect(await x.db.stock.one({ id: s.id })).toMatchObject({ serial: "NEW-1", minimum: 900 });
  });
  it("saves nothing when both changed one field, until the person chooses", async () => {
    const s = await x.stock("Casing", "Onne yard"), was = { name: s.name, serial: s.serial, unit: s.unit, minimum: s.minimum };
    await x.act("sola", "stock.edit", { id: s.id, ...was, minimum: 130 }, { was });
    const mine = { id: s.id, ...was, minimum: 140, serial: "MINE" };
    const e = await x.refused("dayo", "stock.edit", mine, /same time/, { was }), clash = e.data as Clash;
    expect(e.status).toBe(409);
    expect(clash).toMatchObject({ kind: "fields", by: "Sola Hart", fields: [{ key: "minimum", was: String(s.minimum), mine: "140", theirs: "130", now: 130 }] });
    expect(await x.db.stock.one({ id: s.id })).toMatchObject({ minimum: 130, serial: s.serial });
    // Theirs for the minimum. The other change still goes through.
    await x.act("dayo", "stock.edit", mine, { was: { ...was, minimum: 130 }, take: ["minimum"] });
    expect(await x.db.stock.one({ id: s.id })).toMatchObject({ minimum: 130, serial: "MINE" });
    await x.act("dayo", "stock.edit", mine, { was: { ...was, minimum: 130, serial: "MINE" } });
    expect(await x.db.stock.one({ id: s.id })).toMatchObject({ minimum: 140, serial: "MINE" });
  });
  it("adds up many changes sent at the same moment", async () => {
    const s = await x.stock("Barite", "Onne yard");
    await Promise.all(Array.from({ length: 12 }, (_, n) => x.act(n % 2 ? "sola" : "dayo", "stock.issue", { id: s.id, quantity: 5, to: "The crew" })));
    expect((await x.db.stock.one({ id: s.id }))!.onHand).toBe(s.onHand - 60);
    expect(await x.db.movements.count({ stockId: s.id, quantity: -5 })).toBe(12);
  });
  it("does a change once when the connection makes it go out twice", async () => {
    const s = await x.stock("Barite", "Onne yard"), who = await x.as("sola"), send = () => run(who, "stock.issue", { id: s.id, quantity: 7, to: "The crew" }, { clientId: "twice" });
    await Promise.all([send(), send(), send()]);
    expect((await x.db.stock.one({ id: s.id }))!.onHand).toBe(s.onHand - 7);
  });
  it("lets two people fill in different cells of the same day, and asks about the same one", async () => {
    const site = (await x.db.sites.one({ name: "Okun Alpha" }))!.id, all = await x.db.agoServices.find({}, { sort: { sort: 1 } }), on = "2026-12-28";
    const cell = async (n: number) => (await x.db.agoUses.one({ siteId: site, on, serviceId: all[n].id }))?.litres ?? null, [a, b] = [await cell(2), await cell(3)];
    const log = (who: string, n: number, litres: number, was: number | null) => x.act(who, "ago.log", { siteId: site, on, lines: [{ serviceId: all[n].id, litres }] }, { was: { [`line:${all[n].id}`]: was } });
    await Promise.all([log("sola", 2, 210, a), log("ebi", 3, 70, b)]);
    expect([await cell(2), await cell(3)]).toEqual([210, 70]);
    await expect(log("ebi", 2, 250, a)).rejects.toBeInstanceOf(Refuse);
    expect(await cell(2)).toBe(210);
  });
  it("keeps a service someone else added while the list was open", async () => {
    const first = await x.db.agoServices.find({}, { sort: { sort: 1 } }), was = Object.fromEntries(first.flatMap((s) => [[`name:${s.id}`, s.name], [`hidden:${s.id}`, s.hidden]]));
    const list = first.map(({ id, name, hidden }) => ({ id, name, hidden }));
    await x.act("sola", "ago.services", { services: [...list, { name: "Boat landing" }] }, { was });
    await x.act("ebi", "ago.services", { services: list.map((s, n) => (n ? s : { ...s, name: "Main generator" })) }, { was });
    const names = (await x.db.agoServices.find({ hidden: false })).map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["Main generator", "Boat landing"]));
  });
  it("counts every change up by one, so an open page never misses any", async () => {
    const before = (await x.db.pulse.one({ id: 1 }))!.rev, s = await x.stock("Barite", "Onne yard");
    await Promise.all([1, 2, 3].map((quantity) => x.act("sola", "stock.issue", { id: s.id, quantity, to: "The crew" })));
    await x.refused("sola", "stock.issue", { id: s.id, quantity: 1e6, to: "The crew" });
    expect((await x.db.pulse.one({ id: 1 }))!).toMatchObject({ rev: before + 3, who: "Sola Hart", entity: "stock", entityId: s.id });
  });
});
