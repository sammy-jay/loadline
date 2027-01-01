import { beforeAll, describe, expect, it } from "vitest";
import { sample } from "./setup";
import { activityFor } from "./helpers";

let x: Awaited<ReturnType<typeof sample>>;
beforeAll(async () => { x = await sample(); });
const load = async (number: string) => (await x.db.backloads.find({ number }))[0];

describe("receiving a backload", () => {
  it("adds returns to the yard, ends off-hires and leaves missing units out", async () => {
    const b = await load("BL-0418");
    const lines = await x.db.backloadLines.find({ backloadId: b.id });
    const missing = lines.find((l) => l.unitNo === "TWU-3120")!, casing = lines.find((l) => l.unitNo === "TWU-3126")!, welding = lines.find((l) => l.unitNo === "TWU-3115")!;
    const of = async (id: number) => (await x.db.stock.find({ id }))[0].onHand;
    const [c0, r0] = [await of(casing.toStockId!), await of(missing.toStockId!)];
    await x.refused("nkem", "backload.receive", { id: b.id, receivedBy: "Nkem Adu" }, /role/);
    expect(await x.act("sola", "backload.receive", { id: b.id, missing: [missing.id], receivedBy: "Sola Hart" })).toMatchObject({ joined: 14, rentalsEnded: 1 });
    expect(await of(casing.toStockId!)).toBe(c0 + 14);
    expect(await of(missing.toStockId!)).toBe(r0);
    expect((await x.db.rentals.find({ id: welding.rentalId! }))[0].returnedOn).toBe("2026-12-28");
    await x.refused("sola", "backload.receive", { id: b.id, receivedBy: "Sola Hart" }, /already received/);
    // Waste is followed until someone writes down who took it away.
    const waste = lines.filter((l) => l.reason === "Waste" && l.id !== missing.id), paper = { id: b.id, lines: waste.map((l) => l.id), on: "2026-12-28", by: "Brightwater Waste", paper: "DP-7781" };
    await x.refused("nkem", "backload.dispose", paper, /role/);
    await x.refused("sola", "backload.dispose", { ...paper, on: "2026-12-27" }, /before it was received/);
    await x.refused("sola", "backload.dispose", { ...paper, lines: [casing.id] }, /not waste/);
    await x.act("sola", "backload.dispose", paper);
    expect(await x.db.backloadLines.one({ id: waste[0].id })).toMatchObject({ disposal: { on: "2026-12-28", by: "Brightwater Waste", paper: "DP-7781" }, outcome: "Disposed of by Brightwater Waste" });
    await x.refused("sola", "backload.dispose", paper, /already taken away/);
  });
  it("takes a new load from packing to the yard", async () => {
    const [yard, rig] = (await x.as("sola")).sites;
    const { id } = await x.act("sola", "backload.create", { vessel: "MV Tidewell Hope", fromSiteId: rig.id, toSiteId: yard.id, sailOn: "2026-12-29" }) as { id: number };
    const hose = await x.stock("Hydraulic hose", "Okun Alpha");
    const unit = { id, unitNo: "TWU-4000", contents: "Hydraulic hose, 2 m", owner: "Okun stock", kg: 100, reason: "Return", quantity: 2, stockId: hose.id };
    await x.refused("sola", "backload.addLine", { ...unit, quantity: hose.onHand + 1 }, /on hand/);
    await x.act("ebi", "backload.addLine", unit);
    await x.refused("ebi", "backload.addLine", unit, /already on this manifest/);
    await x.refused("ebi", "backload.step", { id, to: "loaded", by: "Ebi Okoro" }, /checked first/);
    for (const to of ["checked", "loaded"]) await x.act("ebi", "backload.step", { id, to, by: "Ebi Okoro" });
    await x.act("ebi", "backload.sail", { id, by: "Ebi Okoro", dueOn: "2026-12-28", dueTime: "20:00" });
    expect((await x.stock("Hydraulic hose", "Okun Alpha")).onHand).toBe(hose.onHand - 2);
    await x.act("sola", "backload.receive", { id, receivedBy: "Sola Hart" });
    expect((await x.stock("Hydraulic hose", "Onne yard")).onHand).toBe(2);
  });
});

describe("stock", () => {
  it("keeps the same change once, however often it is sent", async () => {
    const s = await x.stock("Hydraulic hose", "Okun Alpha"), once = { clientId: "11111111-1111-4111-8111-111111111111" };
    for (let n = 0; n < 2; n++) await x.act("ebi", "stock.issue", { id: s.id, quantity: 1, to: "Crane crew" }, once);
    expect((await x.stock("Hydraulic hose", "Okun Alpha")).onHand).toBe(s.onHand - 1);
  });
  it("asks when two people changed the same count", async () => {
    const s = await x.stock("Hydraulic hose", "Okun Alpha");
    await x.act("sola", "stock.issue", { id: s.id, quantity: 5, to: "Crane crew" });
    const e = await x.refused("ebi", "stock.count", { id: s.id, count: s.onHand - 2, was: s.onHand }, /Two people/);
    expect(e.status).toBe(409);
    expect(e.data).toMatchObject({ kind: "count", mine: s.onHand - 2, theirs: { value: s.onHand - 5, by: "Sola Hart" } });
    await x.act("ebi", "stock.settle", { id: s.id, keep: "mine", count: s.onHand - 2, by: "Ebi Okoro" });
    expect((await x.stock("Hydraulic hose", "Okun Alpha")).onHand).toBe(s.onHand - 2);
  });
  it("never goes below zero", async () => {
    const s = await x.stock("Hydraulic hose", "Okun Alpha");
    await x.refused("ebi", "stock.issue", { id: s.id, quantity: s.onHand + 1, to: "Crane crew" }, /Only/);
  });
  it("closes a transfer when the other site receives it", async () => {
    const s = await x.stock("Hydraulic hose", "Okun Alpha"), [yard] = (await x.as("sola")).sites;
    const open = async () => (await x.db.deliveries.find({ siteId: yard.id })).filter((d) => d.status !== "received" && d.supplier === "Okun Alpha").length;
    const before = await open();
    await x.act("ebi", "stock.issue", { id: s.id, quantity: 3, toSiteId: yard.id });
    expect(await open()).toBe(before + 1);
    await x.act("sola", "stock.add", { name: s.name, siteId: yard.id, quantity: 3 });
    expect(await open()).toBe(before);
  });
});

describe("AGO", () => {
  const ledger = async () => {
    const [, rig] = (await x.as("tari")).sites;
    const days = (await x.db.agoDays.find({ siteId: rig.id })).sort((a, b) => a.on.localeCompare(b.on));
    const tanks = (await x.db.tanks.find({ siteId: rig.id })).reduce((n, k) => n + k.litres, 0);
    days.slice(1).forEach((d, i) => expect(d.opening, d.on).toBe(days[i].opening + days[i].received - days[i].used));
    const last = days.at(-1)!;
    expect(last.opening + last.received - last.used).toBe(tanks);
    return tanks;
  };
  const service = async (name: string) => (await x.db.agoServices.find({ name }))[0];
  const cells = async (on: string) => {
    const names = new Map((await x.db.agoServices.find({})).map((s) => [s.id, s.name]));
    return Object.fromEntries((await x.db.agoUses.find({ on })).map((u) => [names.get(u.serviceId)!, u.litres]));
  };
  const total = async (on: string) => (await x.db.agoDays.find({ on }))[0]?.used;

  it("shares every sample day over the services without a litre missing", async () => {
    for (const d of await x.db.agoDays.find({})) {
      const own = Object.values(await cells(d.on));
      expect(own.reduce((n, v) => n + v, 0), d.on).toBe(d.used);
      expect(Math.min(...own)).toBeGreaterThanOrEqual(0);
    }
  });
  it("records the end of a day by service", async () => {
    const [, rig] = (await x.as("tari")).sites, start = await ledger(), was = await cells("2026-12-28");
    const [crane, truck, cleaning] = [await service("Cranes"), await service("Company trucks"), await service("Cleaning")];
    await x.act("ebi", "ago.log", { siteId: rig.id, on: "2026-12-28", lines: [{ serviceId: crane.id, litres: 450, note: "Crane 1" }, { serviceId: truck.id, litres: 80 }, { serviceId: cleaning.id, litres: null }, { name: "Welding set", litres: 25 }] });
    const now = await cells("2026-12-28");
    expect(now).toEqual({ "Rig generator": was["Rig generator"], Rentals: was.Rentals, Camp: was.Camp, Cranes: 450, "Company trucks": 80, "Welding set": 25 });
    expect(await total("2026-12-28")).toBe(3900 + 250 + 30 - 30 + 25);
    expect(await ledger()).toBe(start - 275);
    const log = await activityFor(x.db, "AGO used on 28 December");
    expect(log.detail.rows).toContainEqual({ what: "Cleaning", before: "30 L", after: "Not recorded" });
    // Correcting one cell keeps its note and only moves the difference.
    await x.act("ebi", "ago.log", { siteId: rig.id, on: "2026-12-28", lines: [{ serviceId: crane.id, litres: 200 }] });
    expect(await ledger()).toBe(start - 25);
    expect((await x.db.agoUses.find({ on: "2026-12-28", serviceId: crane.id }))[0].note).toBe("Crane 1");
  });
  it("takes new lines out of a day that only has a total", async () => {
    const [, rig] = (await x.as("tari")).sites, crane = await service("Cranes"), camp = await service("Camp"), start = await ledger();
    await x.db.agoUses.remove({ on: "2026-12-05" });
    const log = (more: object) => x.act("ebi", "ago.log", { siteId: rig.id, on: "2026-12-05", lines: [], ...more });
    await log({ lines: [{ serviceId: crane.id, litres: 500 }] });
    expect([await total("2026-12-05"), await ledger()]).toEqual([8000, start]);
    await log({ lines: [{ serviceId: camp.id, litres: 9000 }] });
    expect([await total("2026-12-05"), await ledger()]).toEqual([9500, start - 1500]);
    await log({ lines: [{ serviceId: camp.id, litres: 300 }], rest: 0 });
    expect([await total("2026-12-05"), await ledger()]).toEqual([800, start + 7200]);
  });
  it("adds days before the first and after a gap without breaking the ledger", async () => {
    const [, rig] = (await x.as("tari")).sites, crane = await service("Cranes"), start = await ledger();
    await x.act("ebi", "ago.log", { siteId: rig.id, on: "2026-11-27", lines: [{ serviceId: crane.id, litres: 100 }] });
    expect(await ledger()).toBe(start - 100);
  });
  it("refuses what cannot be right", async () => {
    const [yard, rig] = (await x.as("tari")).sites, crane = await service("Cranes"), tankY = (await x.db.tanks.one({ siteId: yard.id }))!;
    const line = [{ serviceId: crane.id, litres: 10 }];
    await x.refused("ebi", "ago.log", { siteId: rig.id, on: "2026-12-29", lines: line }, /future/);
    await x.refused("ebi", "ago.log", { siteId: rig.id, on: "2026-12-28", lines: [{ serviceId: crane.id, litres: 1e6 }] }, /in the tanks/);
    await x.refused("ebi", "ago.log", { siteId: rig.id, on: "2026-12-28", lines: [{ serviceId: crane.id, litres: -1 }] }, /below zero/);
    await x.refused("ebi", "ago.log", { siteId: rig.id, on: "2026-12-27", lines: line, dips: [{ tankId: tankY.id, litres: 5 }] }, /today/);
    await x.refused("ebi", "ago.log", { siteId: rig.id, on: "2026-12-28", lines: line, dips: [{ tankId: tankY.id, litres: 5 }] }, /another site/);
    await x.refused("amara", "ago.log", { siteId: rig.id, on: "2026-12-28", lines: line }, /role/);
  });
  it("keeps old entries when a service leaves the sheet", async () => {
    const all = (await x.db.agoServices.find({})).sort((a, b) => a.sort - b.sort), sent = all.filter((s) => s.name !== "Cranes").map(({ id, name }) => ({ id, name }));
    await x.act("ebi", "ago.services", { services: [...sent.slice(1), { ...sent[0], name: "Generators" }, { name: "Forklift" }] });
    const now = (await x.db.agoServices.find({})).sort((a, b) => a.sort - b.sort);
    expect(now.find((s) => s.name === "Cranes")).toMatchObject({ hidden: true });
    expect(now.filter((s) => !s.hidden).at(-1)!.name).toBe("Forklift");
    expect((await cells("2026-12-27")).Generators).toBeGreaterThan(0);
    const swap = now.filter((s) => !s.hidden).map(({ id, name }) => ({ id, name }));
    [swap[0].name, swap[1].name] = [swap[1].name, swap[0].name];
    await x.act("ebi", "ago.services", { services: swap });
    await x.refused("ebi", "ago.services", { services: [{ name: "Camp" }, { name: "camp" }] }, /twice/);
  });
  it("keeps the ledger and the tanks equal", async () => {
    const [, rig] = (await x.as("tari")).sites, tank = (await x.db.tanks.one({ siteId: rig.id }))!;
    const start = await ledger();
    await x.act("ebi", "ago.in", { tankId: tank.id, litres: 5000, supplier: "Tidewell Marine", waybill: "WB-1" });
    expect(await ledger()).toBe(start + 5000);
    await x.act("ebi", "ago.log", { siteId: rig.id, on: "2026-12-20", lines: [{ serviceId: (await service("Cranes")).id, litres: 1000 }] });
    expect(await ledger()).toBe(start + 5000 - (1000 - 310));
    await x.refused("ebi", "ago.in", { tankId: tank.id, litres: 40000, supplier: "Tidewell Marine" }, /only room/);
    await x.refused("ebi", "ago.in", { tankId: tank.id, litres: 10, supplier: "Tidewell Marine", on: "2026-12-30" }, /future/);
  });
  it("puts a short delivery right once it is accepted", async () => {
    const [d] = (await x.db.agoDeliveries.find({})).filter((v) => v.short === 650), start = await ledger();
    await x.act("tari", "ago.query", { id: d.id, to: "Tidewell Marine", message: "650 L short" });
    await x.act("tari", "ago.accept", { id: d.id });
    expect(await ledger()).toBe(start - 650);
    await x.refused("tari", "ago.accept", { id: d.id }, /settled/);
  });
});
