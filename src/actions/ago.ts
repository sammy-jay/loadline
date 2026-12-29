import { and, asc, desc, eq, gt, gte, lt } from "drizzle-orm";
import { action, amount, day, find, id, maybe, Refuse, t, text, z, type Ctx } from "./engine";
import { addDays, dMonth, moment, local } from "@/lib/dates";
import { litres, num, plural } from "@/lib/format";
import { leftToSplit } from "@/lib/ago";

type Tank = typeof t.tanks.$inferSelect;
const tanksAt = (c: Ctx, siteId: number) => c.tx.select().from(t.tanks).where(and(eq(t.tanks.companyId, c.companyId), eq(t.tanks.siteId, siteId))).orderBy(asc(t.tanks.id));
const siteName = (c: Ctx, siteId: number) => c.s.sites.find((x) => x.id === siteId)?.name ?? "";

/** Changes one day in the ledger. Every later day then opens with the new figure. */
export async function changeDay(c: Ctx, siteId: number, on: string, by: { received?: number; used?: number }) {
  const where = and(eq(t.agoDays.companyId, c.companyId), eq(t.agoDays.siteId, siteId));
  const [last] = await c.tx.select().from(t.agoDays).where(and(where, lt(t.agoDays.on, on))).orderBy(desc(t.agoDays.on)).limit(1);
  const [here] = await c.tx.select().from(t.agoDays).where(and(where, eq(t.agoDays.on, on)));
  if (here) {
    await c.tx.update(t.agoDays).set({ received: here.received + (by.received ?? 0), used: here.used + (by.used ?? 0) }).where(eq(t.agoDays.id, here.id));
  } else {
    // Days nobody wrote anything down for are filled in with no use.
    const [next] = last ? [] : await c.tx.select().from(t.agoDays).where(and(where, gt(t.agoDays.on, on))).orderBy(asc(t.agoDays.on)).limit(1);
    const opening = last ? last.opening + last.received - last.used : next ? next.opening : (await tanksAt(c, siteId)).reduce((s, x) => s + x.litres, 0) - (by.received ?? 0) + (by.used ?? 0);
    const quiet = (d: string) => c.tx.insert(t.agoDays).values({ companyId: c.companyId, siteId, on: d, opening });
    if (last) for (let d = addDays(last.on, 1); d < on; d = addDays(d, 1)) await quiet(d);
    if (next) for (let d = addDays(on, 1); d < next.on; d = addDays(d, 1)) await quiet(d);
    await c.tx.insert(t.agoDays).values({ companyId: c.companyId, siteId, on, opening, received: by.received ?? 0, used: by.used ?? 0 });
  }
  const rows = await c.tx.select().from(t.agoDays).where(and(where, gte(t.agoDays.on, on))).orderBy(asc(t.agoDays.on));
  for (let n = 1; n < rows.length; n++) {
    const opening = rows[n - 1].opening + rows[n - 1].received - rows[n - 1].used;
    if (opening !== rows[n].opening) await c.tx.update(t.agoDays).set({ opening }).where(eq(t.agoDays.id, rows[n].id));
    rows[n].opening = opening;
  }
}
/** Fills the tank picked first, then the others at the same site. */
async function fill(c: Ctx, tanks: Tank[], first: number, add: number) {
  let left = add;
  for (const x of [...tanks].sort((a, b) => (b.id === first ? 1 : 0) - (a.id === first ? 1 : 0))) {
    const put = Math.min(left, x.capacity - x.litres);
    if (put > 0) await c.tx.update(t.tanks).set({ litres: x.litres + put }).where(eq(t.tanks.id, x.id));
    left -= Math.max(0, put);
  }
}
/** Takes from the fullest tank first. A negative amount puts AGO back. */
async function draw(c: Ctx, tanks: Tank[], take: number) {
  if (take < 0) return fill(c, tanks, tanks[0].id, -take);
  let left = take;
  for (const x of [...tanks].sort((a, b) => b.litres - a.litres)) {
    const get = Math.min(left, x.litres);
    if (get > 0) await c.tx.update(t.tanks).set({ litres: x.litres - get }).where(eq(t.tanks.id, x.id));
    left -= get;
  }
}

/** Keeps a reading and points at the delivery when the tank is short. */
async function dipTank(c: Ctx, tankId: number, reading: number) {
  const tank = await find(c, "tanks", tankId, "The tank");
  if (reading > tank.capacity) throw new Refuse(`${tank.name} only holds ${litres(tank.capacity)}`);
  await c.tx.insert(t.agoDips).values({ companyId: c.companyId, tankId: tank.id, on: c.on, at: c.at, litres: reading, records: tank.litres, by: c.s.user.name });
  const missing = Math.round(tank.litres - reading);
  if (missing >= 100) {
    // A tank that is short right after a delivery points at the delivery.
    const own = (await tanksAt(c, tank.siteId)).map((x) => x.id);
    const [d] = (await c.tx.select().from(t.agoDeliveries).where(and(eq(t.agoDeliveries.companyId, c.companyId), gte(t.agoDeliveries.on, addDays(c.on, -1)), eq(t.agoDeliveries.status, "ok"))).orderBy(desc(t.agoDeliveries.on), desc(t.agoDeliveries.id))).filter((x) => own.includes(x.tankId));
    if (d) await c.tx.update(t.agoDeliveries).set({ status: "short", short: missing }).where(eq(t.agoDeliveries.id, d.id));
  }
  await c.log({ title: `Dip reading recorded, ${tank.name}`, sub: "AGO tracker", short: `${tank.name} dipped`, before: `${litres(tank.litres)} by records`, after: `${litres(reading)} by dip`, kind: "added", area: "AGO tracker", entity: "ago", entityId: tank.id });
}
const reading = z.number({ error: "The reading must be a number" }).min(0, "The reading cannot be below zero");
const servicesOf = (c: Ctx) => c.tx.select().from(t.agoServices).where(eq(t.agoServices.companyId, c.companyId)).orderBy(asc(t.agoServices.sort), asc(t.agoServices.id));

export const agoActions = {
  "ago.in": action({
    need: ["AGO tracker", "Edit"],
    input: z.object({ tankId: id, litres: amount("the litres received"), waybill: maybe(60), supplier: text("the supplier"), on: day("the date").optional() }),
    async run(c, i) {
      const tank = await find(c, "tanks", i.tankId, "The tank");
      const tanks = await tanksAt(c, tank.siteId);
      const room = tanks.reduce((s, x) => s + x.capacity - x.litres, 0);
      if (i.litres > room) throw new Refuse(`There is only room for ${litres(room)}. Record the AGO used first.`);
      const on = i.on ?? c.on;
      if (on > c.on) throw new Refuse("The date is in the future");
      const before = tanks.reduce((s, x) => s + x.litres, 0);
      await fill(c, tanks, tank.id, i.litres);
      await changeDay(c, tank.siteId, on, { received: i.litres });
      await c.tx.insert(t.agoDeliveries).values({ companyId: c.companyId, tankId: tank.id, on, litres: i.litres, waybill: i.waybill, supplier: i.supplier });
      await c.log({ title: `AGO received, ${tank.name}`, sub: i.waybill ? `AGO tracker, waybill ${i.waybill}` : "AGO tracker", short: `${litres(i.litres)} of AGO received`, before: litres(before), after: litres(before + i.litres), kind: "added", area: "AGO tracker", entity: "ago", entityId: tank.id });
    },
  }),
  /** The end of a day: litres for each service, and tank readings when someone took them. */
  "ago.log": action({
    need: ["AGO tracker", "Edit"],
    input: z.object({
      siteId: id, on: day("the date"),
      lines: z.array(z.object({ serviceId: id.optional(), name: z.string().trim().max(40, "The service name is too long").optional(), litres: z.number({ error: "Litres must be a number" }).min(0, "Litres cannot be below zero").max(1e7).nullable(), note: z.string().trim().max(120, "The note is too long").optional() })).max(40),
      rest: z.number().min(0).max(1e7).optional(),
      dips: z.array(z.object({ tankId: id, litres: reading })).max(20).optional(),
    }),
    async run(c, i) {
      const tanks = await tanksAt(c, i.siteId);
      if (!tanks.length) throw new Refuse("Add a tank for this site first");
      if (i.on > c.on) throw new Refuse("The date is in the future");
      if (i.dips?.length && i.on !== c.on) throw new Refuse("Tank readings can only be added for today");
      if (i.dips?.some((d) => !tanks.some((x) => x.id === d.tankId))) throw new Refuse("This tank is at another site");
      const services = await servicesOf(c);
      const cell = and(eq(t.agoUses.companyId, c.companyId), eq(t.agoUses.siteId, i.siteId), eq(t.agoUses.on, i.on));
      const had = await c.tx.select().from(t.agoUses).where(cell);
      const [row] = await c.tx.select().from(t.agoDays).where(and(eq(t.agoDays.companyId, c.companyId), eq(t.agoDays.siteId, i.siteId), eq(t.agoDays.on, i.on)));
      const now = new Map(had.map((u) => [u.serviceId, u.litres])), rows: { what: string; before: string; after: string }[] = [];
      const say = (n: number | null | undefined) => (n === null || n === undefined ? "Not recorded" : litres(n));
      for (const l of i.lines) {
        let service = l.serviceId ? services.find((s) => s.id === l.serviceId) : services.find((s) => s.name.toLowerCase() === l.name?.toLowerCase());
        if (!service) {
          if (l.serviceId) throw new Refuse("This service is not on the sheet any more", 404);
          if (!l.name) throw new Refuse("Name the service");
          if (services.length >= 24) throw new Refuse("The sheet holds up to 24 services");
          [service] = await c.tx.insert(t.agoServices).values({ companyId: c.companyId, name: l.name, sort: Math.max(0, ...services.map((s) => s.sort)) + 1 }).returning();
          services.push(service);
        }
        const old = had.find((u) => u.serviceId === service.id), here = and(cell, eq(t.agoUses.serviceId, service.id));
        const note = l.note === undefined ? old?.note ?? null : l.note || null;
        if (l.litres === null) { await c.tx.delete(t.agoUses).where(here); now.delete(service.id); }
        else {
          await c.tx.insert(t.agoUses).values({ companyId: c.companyId, siteId: i.siteId, serviceId: service.id, on: i.on, litres: l.litres, note, by: c.s.user.name })
            .onConflictDoUpdate({ target: [t.agoUses.siteId, t.agoUses.on, t.agoUses.serviceId], set: { litres: l.litres, note, by: c.s.user.name } });
          now.set(service.id, l.litres);
        }
        if ((old?.litres ?? null) !== l.litres) rows.push({ what: service.name, before: say(old?.litres), after: say(l.litres) });
      }
      const wasSplit = had.reduce((n, u) => n + u.litres, 0), split = [...now.values()].reduce((n, v) => n + v, 0), was = row?.used ?? 0;
      const total = split + (i.rest ?? leftToSplit(was, wasSplit, split)), held = tanks.reduce((n, x) => n + x.litres, 0);
      if (total - was > held) throw new Refuse(`Only ${litres(held)} in the tanks by the records`);
      if (total !== was) await draw(c, tanks, total - was);
      if (total !== was || !row) await changeDay(c, i.siteId, i.on, { used: total - was });
      if (rows.length || total !== was) await c.log({
        title: rows.length === 1 ? `AGO used on ${dMonth(i.on)}, ${rows[0].what}` : `AGO used on ${dMonth(i.on)}`, sub: `AGO tracker, ${siteName(c, i.siteId)}`,
        short: rows.length === 1 ? `${rows[0].what}, ${rows[0].after}` : `${litres(total)} of AGO used`,
        before: rows.length === 1 ? rows[0].before : row ? litres(was) : "Not recorded", after: rows.length === 1 ? rows[0].after : litres(total),
        kind: row && (was || had.length) ? "changed" : "added", area: "AGO tracker", entity: "ago", entityId: tanks[0].id, ...(rows.length > 1 ? { detail: { rows } } : {}),
      });
      for (const d of i.dips ?? []) await dipTank(c, d.tankId, d.litres);
      return { total };
    },
  }),
  /** The columns of the sheet, in order. One that is left out goes, or is hidden when old days still use it. */
  "ago.services": action({
    need: ["AGO tracker", "Edit"],
    input: z.object({ services: z.array(z.object({ id: id.optional(), name: text("the service name", 40), hidden: z.boolean().default(false) })).min(1, "Keep at least one service").max(24, "The sheet holds up to 24 services") }),
    async run(c, i) {
      const was = await servicesOf(c), names = i.services.map((s) => s.name.toLowerCase());
      const twice = i.services.find((s, n) => names.indexOf(s.name.toLowerCase()) !== n);
      if (twice) throw new Refuse(`${twice.name} is on the list twice`);
      if (i.services.every((s) => s.hidden)) throw new Refuse("Keep at least one service on the sheet");
      const used = new Set((await c.tx.selectDistinct({ id: t.agoUses.serviceId }).from(t.agoUses).where(eq(t.agoUses.companyId, c.companyId))).map((u) => u.id));
      const gone = was.filter((s) => !i.services.some((x) => x.id === s.id));
      for (const s of gone.filter((x) => !used.has(x.id))) await c.tx.delete(t.agoServices).where(eq(t.agoServices.id, s.id));
      for (const s of gone.filter((x) => used.has(x.id))) {
        if (names.includes(s.name.toLowerCase())) throw new Refuse(`${s.name} already has entries. Keep it instead of adding it again.`);
        await c.tx.update(t.agoServices).set({ hidden: true, sort: 100 + s.sort }).where(eq(t.agoServices.id, s.id));
      }
      // Two services can swap names, so every name is moved out of the way first.
      for (const s of i.services) if (s.id) {
        if (!was.some((x) => x.id === s.id)) throw new Refuse("This service is not on the sheet any more", 404);
        await c.tx.update(t.agoServices).set({ name: `\u0001${s.id}` }).where(eq(t.agoServices.id, s.id));
      }
      for (const [sort, s] of i.services.entries()) {
        if (s.id) await c.tx.update(t.agoServices).set({ name: s.name, hidden: s.hidden, sort }).where(eq(t.agoServices.id, s.id));
        else await c.tx.insert(t.agoServices).values({ companyId: c.companyId, name: s.name, hidden: s.hidden, sort });
      }
      const list = (x: { name: string; hidden: boolean }[]) => x.filter((s) => !s.hidden).map((s) => s.name).join(", ");
      if (list(was) !== list(i.services)) await c.log({ title: "AGO services changed", sub: "AGO tracker", short: `${plural(i.services.filter((s) => !s.hidden).length, "service")} on the AGO sheet`, before: list(was) || "None", after: list(i.services), kind: "changed", area: "AGO tracker", entity: "ago" });
    },
  }),
  "ago.dip": action({
    need: ["AGO tracker", "Edit"],
    input: z.object({ tankId: id, litres: reading }),
    run: (c, i) => dipTank(c, i.tankId, i.litres),
  }),
  "ago.query": action({
    need: ["AGO tracker", "Edit"],
    input: z.object({ id, to: text("who it goes to"), message: text("the message", 5000) }),
    async run(c, i) {
      const d = await find(c, "agoDeliveries", i.id, "The delivery");
      const [con] = await c.tx.select().from(t.contractors).where(and(eq(t.contractors.companyId, c.companyId), eq(t.contractors.name, d.supplier)));
      await c.tx.update(t.agoDeliveries).set({ status: "queried" }).where(eq(t.agoDeliveries.id, d.id));
      await c.log({ title: `Query sent about ${d.waybill ?? "an AGO delivery"}`, sub: `AGO tracker, ${d.supplier}`, short: `${d.waybill ?? "AGO delivery"} queried`, before: `${num(d.short)} L short`, after: "Queried", kind: "changed", area: "AGO tracker", entity: "ago", entityId: d.tankId });
      c.mail({ to: con?.contactEmail ? `${i.to} <${con.contactEmail}>` : i.to, subject: `Query, AGO delivery ${d.waybill ?? ""}`.trim(), body: i.message, entity: "ago", entityId: d.id });
    },
  }),
  "ago.accept": action({
    need: ["AGO tracker", "Edit"],
    input: z.object({ id }),
    async run(c, i) {
      const d = await find(c, "agoDeliveries", i.id, "The delivery");
      if (d.status !== "short" && d.status !== "queried") throw new Refuse("This difference is already settled");
      const tank = await find(c, "tanks", d.tankId, "The tank");
      const tanks = await tanksAt(c, tank.siteId);
      await draw(c, tanks, d.short);
      await changeDay(c, tank.siteId, d.on, { received: -d.short });
      await c.tx.update(t.agoDeliveries).set({ status: "accepted" }).where(eq(t.agoDeliveries.id, d.id));
      // Dips taken since the delivery are compared with the corrected records from now on.
      const [dip] = await c.tx.select().from(t.agoDips).where(and(eq(t.agoDips.tankId, tank.id), gte(t.agoDips.at, moment(d.on)))).orderBy(desc(t.agoDips.at)).limit(1);
      if (dip && local(dip.at).date === d.on) await c.tx.update(t.agoDips).set({ records: dip.records - d.short }).where(eq(t.agoDips.id, dip.id));
      await c.log({ title: `${num(d.short)} L difference accepted`, sub: `AGO tracker, ${d.waybill ?? d.supplier}`, short: `${num(d.short)} L difference accepted`, before: litres(d.litres), after: litres(d.litres - d.short), kind: "changed", area: "AGO tracker", entity: "ago", entityId: tank.id });
    },
  }),
};
