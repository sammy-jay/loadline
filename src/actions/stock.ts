import { APP_NAME } from "@/lib/app";
import { action, amount, find, id, maybe, nextCode, Refuse, text, z, type Ctx, type Row } from "./engine";
import { num } from "@/lib/format";
import { can } from "@/lib/roles";

type Stock = Row<"stock">;
export const qty = (n: number, unit: string) => `${num(n, 2)} ${unit}`;
const place = (c: Ctx, siteId: number) => {
  const s = c.s.sites.find((x) => x.id === siteId);
  if (!s) throw new Refuse("This site does not exist");
  return s;
};
/** Changes what is on hand and writes the movement. */
export async function move(c: Ctx, s: Stock, by: number, m: { movement: string; note: string; reference?: string | null; title?: string; by?: string; /** A manager said it may go below zero, and why. */ below?: string | null }) {
  const onHand = Math.round((s.onHand + by) * 1000) / 1000;
  if (onHand < 0) {
    const boss = can(c.s.user.role, "Inventory", "Full");
    if (!m.below) throw new Refuse(`Only ${qty(s.onHand, s.unit)} of ${s.shortName.toLowerCase()} on hand${boss ? ". Give a reason to go below zero." : ""}`, 400, boss ? { kind: "below" } : undefined);
    if (!boss) throw new Refuse("Only a manager can let stock go below zero", 403);
  }
  const who = m.by ?? c.s.user.name;
  await c.tx.stock.set({ id: s.id }, { onHand, changedAt: c.at, changedBy: who === "Automatic" ? APP_NAME : who, changeNote: m.note });
  await c.tx.movements.add({ companyId: c.companyId, stockId: s.id, title: m.title ?? s.shortName, movement: m.movement, note: m.note, reference: m.reference, quantity: by, by: who, at: c.at });
  return onHand;
}
export async function findOrAdd(c: Ctx, name: string, siteId: number, more: Partial<Stock> = {}): Promise<Stock> {
  const here = await c.tx.stock.find({ companyId: c.companyId, siteId });
  const same = here.find((x) => x.name.toLowerCase() === name.toLowerCase()) ?? here.find((x) => more.serial && x.serial.toLowerCase() === more.serial.toLowerCase());
  if (same) return same;
  const code = (await nextCode(c, "stock", "MAT", 101, 4))();
  const row = await c.tx.stock.add({ companyId: c.companyId, siteId, code, name, shortName: name.split(",")[0], unit: more.unit || "off", serial: more.serial ?? "", minimum: more.minimum ?? 0, atRepair: more.atRepair ?? 0 });
  return row;
}

export const stockActions = {
  "stock.add": action({
    need: ["Inventory", "Edit"],
    input: z.object({ name: text("the material"), siteId: id, quantity: amount("the quantity"), waybill: maybe(60), serial: maybe(60), receivedBy: maybe(80), unit: maybe(20), minimum: z.number().min(0).optional() }),
    async run(c, i) {
      const site = place(c, i.siteId);
      const s = await findOrAdd(c, i.name, i.siteId, { serial: i.serial ?? "", unit: i.unit ?? "off", minimum: i.minimum ?? 0 });
      const by = i.receivedBy ?? c.s.user.name;
      const after = await move(c, s, i.quantity, { movement: `Received at ${site.name}`, note: `${num(i.quantity, 2)} received at ${site.name}`, reference: i.waybill, by });
      if (!s.serial && i.serial) await c.tx.stock.set({ id: s.id }, { serial: i.serial });
      if (i.waybill) await c.tx.deliveries.set({ companyId: c.companyId, waybill: i.waybill }, { status: "received" });
      else {
        // A transfer between sites has no waybill, so it is matched by material and quantity.
        const open = await c.tx.deliveries.find({ companyId: c.companyId, siteId: i.siteId, waybill: null, status: { $ne: "received" } }, { sort: { id: 1 } });
        const one = open.find((d) => d.quantity === i.quantity && (d.stockId === s.id || (!d.stockId && d.label.startsWith(`${s.shortName}, `))));
        if (one) await c.tx.deliveries.set({ id: one.id }, { status: "received", stockId: s.id });
      }
      await c.log({ title: `${s.shortName} received`, sub: i.waybill ? `Inventory, waybill ${i.waybill}` : `Inventory, ${site.name}`, short: `${qty(i.quantity, s.unit)} ${s.shortName.toLowerCase()} received`, before: qty(s.onHand, s.unit), after: qty(after, s.unit), kind: "added", area: "Inventory", entity: "stock", entityId: s.id });
      return { id: s.id, onHand: after };
    },
  }),
  "stock.issue": action({
    need: ["Inventory", "Edit"],
    input: z.object({ id, quantity: amount("the quantity"), toSiteId: id.nullish(), to: maybe(120), below: maybe(300) }),
    async run(c, i) {
      const s = await find(c, "stock", i.id, "The material");
      if (i.toSiteId === s.siteId) throw new Refuse("It is already at this site");
      const to = i.toSiteId ? place(c, i.toSiteId) : null;
      if (!to && !i.to) throw new Refuse("Fill in who it goes to");
      const movement = to ? `Sent to ${to.name}` : `Issued to ${i.to}`;
      const after = await move(c, s, -i.quantity, { below: i.below, movement, note: to ? `${num(i.quantity, 2)} sent to ${to.name}` : `Issued ${qty(i.quantity, s.unit)} to ${i.to}` });
      if (to) {
        const there = await c.tx.stock.find({ companyId: c.companyId, siteId: to.id });
        await c.tx.deliveries.add({
          companyId: c.companyId, siteId: to.id, stockId: there.find((x) => x.name === s.name)?.id ?? null, label: `${s.shortName}, ${num(i.quantity, 2)}`, longLabel: `${s.shortName}, ${qty(i.quantity, s.unit)}`,
          quantity: i.quantity, unit: s.unit, supplier: place(c, s.siteId).name, dueOn: c.on, status: "expected",
        });
      }
      await c.log({ title: `${s.shortName} ${to ? "sent to " + to.name : "issued"}`, sub: to ? `Inventory, from ${place(c, s.siteId).name}` : `Inventory, to ${i.to}`, short: `${s.shortName} ${to ? "sent to " + to.name : "issued"}`, before: qty(s.onHand, s.unit), after: qty(after, s.unit), kind: "changed", area: "Inventory", entity: "stock", entityId: s.id, detail: after < 0 ? { reason: `Below zero: ${i.below}` } : undefined });
      return { onHand: after };
    },
  }),
  "stock.count": action({
    need: ["Inventory", "Edit"],
    input: z.object({ id, count: z.number({ error: "The count must be a number" }).min(0, "The count cannot be below zero").max(1e9), was: z.number(), note: maybe(300) }),
    async run(c, i) {
      const s = await find(c, "stock", i.id, "The material");
      const site = place(c, s.siteId);
      if (s.onHand !== i.was && s.onHand !== i.count) throw new Refuse("Two people changed this stock", 409, {
        kind: "count", stockId: s.id, name: s.name.replace(/, m$/, ""), site: site.name, unit: s.unit, was: i.was, mine: i.count, theirs: { value: s.onHand, by: s.changedBy ?? "Someone", at: s.changedAt?.toISOString() ?? null, note: s.changeNote ?? "Changed the stock" },
      });
      const diff = i.count - s.onHand;
      if (diff) await move(c, s, diff, { movement: "Counted", note: i.note ?? `Counted ${qty(i.count, s.unit)}` });
      await c.tx.stock.set({ id: s.id }, { countedAt: c.at });
      await c.tx.tasks.set({ stockId: s.id, doneAt: null }, { doneAt: c.at });
      await c.log({ title: `${s.shortName} counted`, sub: `Inventory, ${site.name}`, short: `${s.shortName} counted`, before: qty(s.onHand, s.unit), after: qty(i.count, s.unit), kind: "changed", area: "Inventory", entity: "stock", entityId: s.id, detail: i.note ? { reason: i.note } : undefined });
    },
  }),
  "stock.settle": action({
    need: ["Inventory", "Edit"],
    input: z.object({ id, keep: z.enum(["mine", "theirs", "recount"]), count: z.number().min(0), by: text("who counted"), note: maybe(300) }),
    async run(c, i) {
      const s = await find(c, "stock", i.id, "The material");
      const site = place(c, s.siteId);
      if (i.keep === "mine" && s.onHand !== i.count) {
        await move(c, s, i.count - s.onHand, { movement: "Counted", note: `Counted ${qty(i.count, s.unit)}`, by: i.by });
        await c.tx.stock.set({ id: s.id }, { countedAt: c.at });
      }
      if (i.keep === "recount") await c.tx.tasks.add({ companyId: c.companyId, stockId: s.id, title: `Count ${s.shortName.toLowerCase()} again at ${site.name}`, assignee: i.by, createdAt: c.at });
      const after = i.keep === "mine" ? i.count : s.onHand;
      await c.log({
        title: i.keep === "recount" ? `New count asked for, ${s.shortName.toLowerCase()}` : `Two counts of ${s.shortName.toLowerCase()} settled`, sub: `Inventory, ${site.name}`, before: `${qty(i.count, s.unit)} or ${qty(s.onHand, s.unit)}`,
        after: i.keep === "recount" ? `${qty(after, s.unit)} until counted` : qty(after, s.unit), kind: "changed", area: "Inventory", entity: "stock", entityId: s.id, detail: i.note ? { reason: i.note } : undefined,
      });
    },
  }),
  "stock.repaired": action({
    need: ["Inventory", "Edit"],
    input: z.object({ id, quantity: amount("the quantity") }),
    async run(c, i) {
      const s = await find(c, "stock", i.id, "The material");
      if (i.quantity > s.atRepair) throw new Refuse(`Only ${num(s.atRepair)} at repair`);
      const after = await move(c, s, i.quantity, { movement: "Back from repair", note: `${num(i.quantity)} back from repair` });
      await c.tx.stock.set({ id: s.id }, { atRepair: s.atRepair - i.quantity });
      await c.log({ title: `${s.shortName} back from repair`, sub: `Inventory, ${place(c, s.siteId).name}`, before: qty(s.onHand, s.unit), after: qty(after, s.unit), kind: "changed", area: "Inventory", entity: "stock", entityId: s.id });
    },
  }),
  "stock.edit": action({
    need: ["Inventory", "Edit"],
    input: z.object({ id, name: text("the material"), serial: maybe(60), unit: text("the unit", 20), minimum: z.number({ error: "The minimum must be a number" }).min(0, "The minimum cannot be below zero") }),
    async run(c, i) {
      const s = await find(c, "stock", i.id, "The material");
      Object.assign(i, await c.merge({ title: s.name, entity: "stock", entityId: s.id }, {
        name: { label: "Name", now: s.name, mine: i.name }, serial: { label: "Serial or batch", now: s.serial || null, mine: i.serial },
        unit: { label: "Unit", now: s.unit, mine: i.unit }, minimum: { label: "Minimum", now: s.minimum, mine: i.minimum, say: (v) => num(Number(v)) },
      }));
      await c.tx.stock.set({ id: s.id }, { name: i.name, shortName: i.name === s.name ? s.shortName : i.name.split(",")[0], serial: i.serial ?? "", unit: i.unit, minimum: i.minimum });
      const rows = [["Name", s.name, i.name], ["Serial or batch", s.serial, i.serial ?? ""], ["Unit", s.unit, i.unit], ["Minimum", num(s.minimum), num(i.minimum)]].filter(([, a, b]) => a !== b).map(([what, before, after]) => ({ what, before: before || "Blank", after: after || "Blank" }));
      if (rows.length) await c.log({ title: `${s.shortName} details changed`, sub: `Inventory, ${s.code}`, before: rows[0].before, after: rows[0].after, kind: "changed", area: "Inventory", entity: "stock", entityId: s.id, detail: { rows } });
    },
  }),
};
