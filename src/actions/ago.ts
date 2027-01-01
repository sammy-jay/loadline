import { action, amount, day, find, id, maybe, Refuse, text, z, type Ctx, type Row } from "./engine";
import { addDays, dMonth, moment, local } from "@/lib/dates";
import { litres, num, plural } from "@/lib/format";
import { leftToSplit } from "@/lib/ago";

type Tank = Row<"tanks">;
const tanksAt = (c: Ctx, siteId: number) => c.tx.tanks.find({ companyId: c.companyId, siteId }, { sort: { id: 1 } });
const siteName = (c: Ctx, siteId: number) => c.s.sites.find((x) => x.id === siteId)?.name ?? "";

/** Changes one day in the ledger. Every later day then opens with the new figure. */
export async function changeDay(c: Ctx, siteId: number, on: string, by: { received?: number; used?: number }) {
  const where = { companyId: c.companyId, siteId };
  const last = await c.tx.agoDays.one({ ...where, on: { $lt: on } }, { on: -1 });
  const here = await c.tx.agoDays.one({ ...where, on });
  if (here) {
    await c.tx.agoDays.set({ id: here.id }, { received: here.received + (by.received ?? 0), used: here.used + (by.used ?? 0) });
  } else {
    // Days nobody wrote anything down for are filled in with no use.
    const [next] = last ? [] : await c.tx.agoDays.find({ ...where, on: { $gt: on } }, { sort: { on: 1 }, limit: 1 });
    const opening = last ? last.opening + last.received - last.used : next ? next.opening : (await tanksAt(c, siteId)).reduce((s, x) => s + x.litres, 0) - (by.received ?? 0) + (by.used ?? 0);
    const quiet = (d: string) => c.tx.agoDays.add({ companyId: c.companyId, siteId, on: d, opening });
    if (last) for (let d = addDays(last.on, 1); d < on; d = addDays(d, 1)) await quiet(d);
    if (next) for (let d = addDays(on, 1); d < next.on; d = addDays(d, 1)) await quiet(d);
    await c.tx.agoDays.add({ companyId: c.companyId, siteId, on, opening, received: by.received ?? 0, used: by.used ?? 0 });
  }
  const rows = await c.tx.agoDays.find({ ...where, on: { $gte: on } }, { sort: { on: 1 } });
  for (let n = 1; n < rows.length; n++) {
    const opening = rows[n - 1].opening + rows[n - 1].received - rows[n - 1].used;
    if (opening !== rows[n].opening) await c.tx.agoDays.set({ id: rows[n].id }, { opening });
    rows[n].opening = opening;
  }
}
/** Fills the tank picked first, then the others at the same site. */
async function fill(c: Ctx, tanks: Tank[], first: number, add: number) {
  let left = add;
  for (const x of [...tanks].sort((a, b) => (b.id === first ? 1 : 0) - (a.id === first ? 1 : 0))) {
    const put = Math.min(left, x.capacity - x.litres);
    if (put > 0) await c.tx.tanks.set({ id: x.id }, { litres: x.litres + put });
    left -= Math.max(0, put);
  }
}
/** Takes from the fullest tank first. A negative amount puts AGO back. */
async function draw(c: Ctx, tanks: Tank[], take: number) {
  if (take < 0) return fill(c, tanks, tanks[0].id, -take);
  let left = take;
  for (const x of [...tanks].sort((a, b) => b.litres - a.litres)) {
    const get = Math.min(left, x.litres);
    if (get > 0) await c.tx.tanks.set({ id: x.id }, { litres: x.litres - get });
    left -= get;
  }
}

/** Keeps a reading and points at the delivery when the tank is short. */
async function dipTank(c: Ctx, tankId: number, reading: number) {
  const tank = await find(c, "tanks", tankId, "The tank");
  if (reading > tank.capacity) throw new Refuse(`${tank.name} only holds ${litres(tank.capacity)}`);
  await c.tx.agoDips.add({ companyId: c.companyId, tankId: tank.id, on: c.on, at: c.at, litres: reading, records: tank.litres, by: c.s.user.name });
  const missing = Math.round(tank.litres - reading);
  // A small difference is normal. The company says how much is still fine.
  if (missing > c.s.company.agoAllowed && (c.s.company.agoAllowed > 0 || missing >= 100)) {
    // A tank that is short right after a delivery points at the delivery.
    const own = (await tanksAt(c, tank.siteId)).map((x) => x.id);
    const [d] = (await c.tx.agoDeliveries.find({ companyId: c.companyId, on: { $gte: addDays(c.on, -1) }, status: "ok" }, { sort: { on: -1, id: -1 } })).filter((x) => own.includes(x.tankId));
    if (d) await c.tx.agoDeliveries.set({ id: d.id }, { status: "short", short: missing });
  }
  await c.log({ title: `Dip reading recorded, ${tank.name}`, sub: "AGO tracker", short: `${tank.name} dipped`, before: `${litres(tank.litres)} by records`, after: `${litres(reading)} by dip`, kind: "added", area: "AGO tracker", entity: "ago", entityId: tank.id });
}
const reading = z.number({ error: "The reading must be a number" }).min(0, "The reading cannot be below zero");
const servicesOf = (c: Ctx) => c.tx.agoServices.find({ companyId: c.companyId }, { sort: { sort: 1, id: 1 } });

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
      await c.tx.agoDeliveries.add({ companyId: c.companyId, tankId: tank.id, on, litres: i.litres, waybill: i.waybill, supplier: i.supplier });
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
      const cell = { companyId: c.companyId, siteId: i.siteId, on: i.on };
      const had = await c.tx.agoUses.find(cell);
      const row = await c.tx.agoDays.one({ companyId: c.companyId, siteId: i.siteId, on: i.on });
      const now = new Map(had.map((u) => [u.serviceId, u.litres])), rows: { what: string; before: string; after: string }[] = [];
      const say = (n: number | null | undefined) => (n === null || n === undefined ? "Not recorded" : litres(n));
      const both: Parameters<Ctx["merge"]>[1] = {};
      for (const l of i.lines) {
        const s = services.find((x) => x.id === l.serviceId), old = had.find((u) => u.serviceId === l.serviceId);
        if (!s) continue;
        both[`line:${s.id}`] = { label: s.name, now: old?.litres ?? null, mine: l.litres, say: (v) => litres(Number(v)) };
        if (l.note !== undefined) both[`note:${s.id}`] = { label: `Note for ${s.name}`, now: old?.note ?? null, mine: l.note || null };
      }
      if (i.rest !== undefined) both.rest = { label: "Not split", now: Math.max(0, (row?.used ?? 0) - had.reduce((n, u) => n + u.litres, 0)), mine: i.rest, say: (v) => litres(Number(v)) };
      const m = (await c.merge({ title: `AGO used on ${dMonth(i.on)}`, entity: "ago", entityId: tanks[0].id }, both)) as Record<string, number | string | null>;
      const rest = i.rest === undefined ? undefined : Number(m.rest);
      for (const l of i.lines) {
        const k = l.serviceId, use = k && `line:${k}` in m ? (m[`line:${k}`] as number | null) : l.litres, said = k && `note:${k}` in m ? (m[`note:${k}`] as string | null) ?? "" : l.note;
        let service = l.serviceId ? services.find((s) => s.id === l.serviceId) : services.find((s) => s.name.toLowerCase() === l.name?.toLowerCase());
        if (!service) {
          if (l.serviceId) throw new Refuse("This service is not on the sheet any more", 404);
          if (!l.name) throw new Refuse("Name the service");
          if (services.length >= 24) throw new Refuse("The sheet holds up to 24 services");
          service = await c.tx.agoServices.add({ companyId: c.companyId, name: l.name, sort: Math.max(0, ...services.map((s) => s.sort)) + 1 });
          services.push(service);
        }
        const old = had.find((u) => u.serviceId === service.id), here = { ...cell, serviceId: service.id };
        const note = said === undefined ? old?.note ?? null : said || null;
        if (use === null) { await c.tx.agoUses.remove(here); now.delete(service.id); }
        else {
          if (old?.litres !== use || (old?.note ?? null) !== note) await c.tx.agoUses.put(here, { litres: use, note, by: c.s.user.name });
          now.set(service.id, use);
        }
        if ((old?.litres ?? null) !== use) rows.push({ what: service.name, before: say(old?.litres), after: say(use) });
      }
      const wasSplit = had.reduce((n, u) => n + u.litres, 0), split = [...now.values()].reduce((n, v) => n + v, 0), was = row?.used ?? 0;
      const total = split + (rest ?? leftToSplit(was, wasSplit, split)), held = tanks.reduce((n, x) => n + x.litres, 0);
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
      const was = await servicesOf(c), both: Parameters<Ctx["merge"]>[1] = {};
      for (const s of i.services) {
        const here = was.find((x) => x.id === s.id);
        if (here) { both[`name:${here.id}`] = { label: `Name of ${here.name}`, now: here.name, mine: s.name }; both[`hidden:${here.id}`] = { label: here.name, now: here.hidden, mine: s.hidden, say: (v) => (v ? "Hidden" : "On the sheet") }; }
      }
      const m = (await c.merge({ title: "Services on the AGO sheet", entity: "ago" }, both)) as Record<string, unknown>;
      // Services someone else added meanwhile stay, after the ones on this person's list. Ones they took away stay away.
      const want = [
        ...i.services.filter((s) => !s.id || was.some((x) => x.id === s.id)).map((s) => (s.id ? { id: s.id, name: m[`name:${s.id}`] as string, hidden: m[`hidden:${s.id}`] as boolean } : s)),
        ...was.filter((s) => !i.services.some((x) => x.id === s.id) && !c.knew(`name:${s.id}`)).map(({ id, name, hidden }) => ({ id, name, hidden })),
      ];
      const names = want.map((s) => s.name.toLowerCase()), twice = want.find((s, n) => names.indexOf(s.name.toLowerCase()) !== n);
      if (twice) throw new Refuse(`${twice.name} is on the list twice`);
      if (want.every((s) => s.hidden)) throw new Refuse("Keep at least one service on the sheet");
      const used = new Set((await c.tx.agoUses.find({ companyId: c.companyId })).map((u) => u.serviceId));
      const gone = was.filter((s) => !want.some((x) => x.id === s.id));
      for (const s of gone.filter((x) => !used.has(x.id))) await c.tx.agoServices.remove({ id: s.id });
      for (const s of gone.filter((x) => used.has(x.id))) {
        if (names.includes(s.name.toLowerCase())) throw new Refuse(`${s.name} already has entries. Keep it instead of adding it again.`);
        await c.tx.agoServices.set({ id: s.id }, { hidden: true, sort: 100 + s.sort });
      }
      // Two services can swap names, so every name is moved out of the way first.
      for (const s of want) if (s.id && was.find((x) => x.id === s.id)!.name !== s.name) await c.tx.agoServices.set({ id: s.id }, { name: `\u0001${s.id}` });
      for (const [sort, s] of want.entries()) {
        if (s.id) await c.tx.agoServices.set({ id: s.id }, { name: s.name, hidden: s.hidden, sort });
        else await c.tx.agoServices.add({ companyId: c.companyId, name: s.name, hidden: s.hidden, sort });
      }
      const list = (x: { name: string; hidden: boolean }[]) => x.filter((s) => !s.hidden).map((s) => s.name).join(", ");
      if (list(was) !== list(want)) await c.log({ title: "AGO services changed", sub: "AGO tracker", short: `${plural(want.filter((s) => !s.hidden).length, "service")} on the AGO sheet`, before: list(was) || "None", after: list(want), kind: "changed", area: "AGO tracker", entity: "ago" });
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
      const con = await c.tx.contractors.one({ companyId: c.companyId, name: d.supplier });
      await c.tx.agoDeliveries.set({ id: d.id }, { status: "queried" });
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
      await c.tx.agoDeliveries.set({ id: d.id }, { status: "accepted" });
      // Dips taken since the delivery are compared with the corrected records from now on.
      const dip = await c.tx.agoDips.one({ tankId: tank.id, at: { $gte: moment(d.on) } }, { at: -1 });
      if (dip && local(dip.at).date === d.on) await c.tx.agoDips.set({ id: dip.id }, { records: dip.records - d.short });
      await c.log({ title: `${num(d.short)} L difference accepted`, sub: `AGO tracker, ${d.waybill ?? d.supplier}`, short: `${num(d.short)} L difference accepted`, before: litres(d.litres), after: litres(d.litres - d.short), kind: "changed", area: "AGO tracker", entity: "ago", entityId: tank.id });
    },
  }),
};
