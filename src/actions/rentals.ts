import { action, amount, day, find, id, maybe, nextCode, Refuse, text, z } from "./engine";
import { dMonth, dMonthYear } from "@/lib/dates";
import { costUntil, hireCost } from "@/lib/hire";
import { firstWord, money } from "@/lib/format";
import { applied, OPEN_END, stepText } from "@/lib/steps";
import { words } from "@/lib/sides";
import { propose, tellOther, type Say, type ShareRow } from "@/share/engine";
import { actorOf, mirror, shareOf } from "@/share/company";
import type { Ctx, Row } from "./engine";

export const shortName = (name: string) => { const s = name.split(",")[0]; return s.length > 16 ? firstWord(s) : s; };
const plan = (r: Row<"rentals">, endOn: string) => { const { days, cost } = costUntil({ ...r, countLast: r.countLast ?? true }, endOn); return { days: String(days), cost: money(cost, r.currency) }; };
const rate = (what: string) => z.number({ error: `${what} must be a number` }).int().min(0, `${what} cannot be below zero`).max(1e13);
/** Ends a hire. Also used when a backload is received. */
export async function endHire(c: Ctx, rentalId: number, on: string, why: string) {
  const r = await find(c, "rentals", rentalId, "The hire");
  if (r.returnedOn) return { ...r, asked: false };
  const sh = await shareOf(c, r);
  // Nobody ends a shared hire alone. The other side is asked, and it ends once they agree.
  if (sh?.agreed) { await propose(actorOf(c, r.side), sh, { kind: "offhire", from: on, note: why }); return { ...r, asked: true }; }
  await c.tx.rentals.set({ id: r.id }, { returnedOn: on });
  await c.hist("rental", r.id, why);
  return { ...r, asked: false };
}
const over = (r: Row<"rentals">, on: string) => { if (r.cancelledAt) throw new Refuse("This hire was cancelled"); if (r.returnedOn && r.returnedOn <= on) throw new Refuse("This item has already been returned"); };

/**
 * Changes what a hire costs or how long it lasts. On a hire both sides agreed on, this only asks the other side.
 * Otherwise it counts right away.
 */
async function change(c: Ctx, r: Row<"rentals">, say: Say, e: { title: string; short: string; before: string; after: string }) {
  const sh = await shareOf(c, r);
  if (sh?.agreed) { const out = await propose(actorOf(c, r.side), sh, say); return { asked: !out.agreed }; }
  const s = { kind: say.kind, from: say.from, to: say.to ?? say.from, dayRate: say.dayRate ?? null, standbyRate: say.standbyRate ?? null };
  await c.tx.rentals.set({ id: r.id }, applied(r, s));
  await c.hist("rental", r.id, stepText(s, r.currency));
  await c.log({ ...e, sub: `Hire ${r.code}`, kind: "changed", area: "Rentals", entity: "rental", entityId: r.id, detail: say.note ? { reason: say.note } : undefined });
  if (sh) await mirror(c, sh, r.id);
  return { asked: false };
}
const site = (c: Ctx, x?: number | null) => { if (x && !c.s.sites.some((y) => y.id === x)) throw new Refuse("This site does not exist"); return x; };
async function budget(c: Ctx, x?: number | null) { if (x) await find(c, "budgets", x, "The budget"); return x ?? null; }
async function party(c: Ctx, x: number) {
  const con = await find(c, "contractors", x, `The ${words(c.s.side).party.toLowerCase()}`);
  if (con.side !== c.s.side) throw new Refuse(`${con.name} is on your other side`);
  return con;
}

export const rentalActions = {
  "rental.add": action({
    need: ["Rentals", "Edit"],
    input: z.object({
      name: text("what is hired"), what: z.enum(["item", "service"]).default("item"), contractorId: id, serial: z.string().trim().max(60, "The serial number is too long").default(""), waybill: maybe(60), startOn: day("the start date"), endOn: day("the planned off-hire"),
      currency: z.enum(["USD", "NGN"]), dayRate: amount("the day rate"), standbyRate: rate("The standby rate").nullish(), siteId: id.nullish(), equipmentId: id.nullish(), budgetId: id.nullish(), requestId: id.nullish(), note: maybe(1000), buyPrice: rate("The price").nullish(),
    }),
    async run(c, { requestId, ...i }) {
      if (i.endOn < i.startOn) throw new Refuse("The off-hire date is before the start date");
      if (i.what === "item" && !i.serial) throw new Refuse("Fill in the serial number");
      const con = await party(c, i.contractorId), side = c.s.side;
      const siteId = side === "out" ? null : site(c, i.siteId ?? c.s.user.siteId ?? c.s.sites.find((x) => x.kind === "field")?.id ?? c.s.sites[0]?.id);
      const gear = side === "out" && i.equipmentId ? await free(c, i.equipmentId, i.startOn, i.endOn) : null;
      const code = (await nextCode(c, "rentals", "RN", 1001, 4))();
      const r = await c.tx.rentals.add({ ...i, side, siteId, budgetId: side === "in" ? await budget(c, i.budgetId) : null, equipmentId: gear?.id ?? null, standbyRate: i.standbyRate ?? null, buyPrice: i.buyPrice ?? null, companyId: c.companyId, code, shortName: shortName(i.name), dayRate: Math.round(i.dayRate) });
      if (requestId) {
        const q = await find(c, "requests", requestId, "The request");
        if (q.status !== "approved") throw new Refuse("This request is not approved yet");
        await c.tx.requests.set({ id: q.id }, { status: "done", rentalId: r.id });
      }
      await c.hist("rental", r.id, `${i.startOn > c.on ? "Planned" : "Went on hire"}, ${c.s.user.name}`);
      await c.log({ title: `${i.name.split(",")[0]} added`, sub: `Hire ${code}, ${con.name}`, short: `${shortName(i.name)} added`, before: null, after: `${money(r.dayRate, r.currency)} a day`, kind: "added", area: "Rentals", entity: "rental", entityId: r.id });
      return { id: r.id, code };
    },
  }),
  /** What describes the hire, without changing its days or its cost. */
  "rental.edit": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, name: text("what is hired"), serial: z.string().trim().max(60), waybill: maybe(60), siteId: id.nullish(), budgetId: id.nullish(), note: maybe(1000), buyPrice: rate("The price").nullish() }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire"), names = { site: (v: unknown) => c.s.sites.find((x) => x.id === v)?.name ?? "None" };
      const budgets = await c.tx.budgets.find({ companyId: c.companyId });
      const m = await c.merge({ title: r.name, entity: "rental", entityId: r.id }, {
        name: { label: "Name", now: r.name, mine: i.name }, serial: { label: "Serial number", now: r.serial, mine: i.serial }, waybill: { label: "Waybill", now: r.waybill, mine: i.waybill }, siteId: { label: "Site", now: r.siteId, mine: i.siteId ?? null, say: names.site },
        budgetId: { label: "Budget", now: r.budgetId, mine: i.budgetId ?? null, say: (v) => budgets.find((b) => b.id === v)?.name ?? "None" }, note: { label: "Note", now: r.note, mine: i.note }, buyPrice: { label: "Price to buy", now: r.buyPrice, mine: i.buyPrice ?? null, say: (v) => money(Number(v), r.currency) },
      }) as Pick<Row<"rentals">, "name" | "serial" | "waybill" | "siteId" | "budgetId" | "note" | "buyPrice">;
      site(c, m.siteId); await budget(c, m.budgetId);
      const say = (v: unknown, k: string) => (v === null || v === "" ? "Blank" : k === "siteId" ? names.site(v) : k === "budgetId" ? budgets.find((b) => b.id === v)?.name ?? "None" : k === "buyPrice" ? money(Number(v), r.currency) : String(v));
      const LABEL = { name: "Name", serial: "Serial number", waybill: "Waybill", siteId: "Site", budgetId: "Budget", note: "Private note", buyPrice: "Price to buy" };
      const rows = (Object.keys(LABEL) as (keyof typeof LABEL)[]).filter((k) => (r[k] ?? null) !== (m[k] ?? null)).map((k) => ({ what: LABEL[k], before: say(r[k], k), after: say(m[k], k) }));
      if (!rows.length) return;
      await c.tx.rentals.set({ id: r.id }, { ...m, shortName: shortName(m.name) });
      await c.log({ title: `${m.name.split(",")[0]} details changed`, sub: `Hire ${r.code}`, before: `${rows[0].what}: ${rows[0].before}`, after: `${rows[0].what}: ${rows[0].after}`, kind: "changed", area: "Rentals", entity: "rental", entityId: r.id, detail: { rows } });
      const sh = await shareOf(c, r);
      if (sh && !sh.agreed) await mirror(c, sh, r.id);
    },
  }),
  "rental.extend": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, endOn: day("the new off-hire date"), reason: maybe(500) }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire");
      over(r, c.on);
      i.endOn = (await c.merge({ title: `${r.name}, off-hire`, entity: "rental", entityId: r.id }, { endOn: { label: "Planned off-hire", now: r.endOn, mine: i.endOn, say: (v) => dMonthYear(String(v)) } })).endOn;
      if (i.endOn < r.startOn) throw new Refuse("The off-hire date is before the start date");
      if (i.endOn === r.endOn && c.took) return;
      if (i.endOn === r.endOn) throw new Refuse(`Off-hire is already ${dMonthYear(r.endOn)}`);
      const sh = await shareOf(c, r);
      if (sh?.agreed) { const out = await propose(actorOf(c, r.side), sh, { kind: "extend", from: i.endOn, note: i.reason }); return { asked: !out.agreed }; }
      const con = await find(c, "contractors", r.contractorId, "The contractor");
      const [a, b] = [plan(r, r.endOn), plan(r, i.endOn)];
      await c.tx.rentals.set({ id: r.id }, { endOn: i.endOn });
      await c.hist("rental", r.id, `Off-hire moved to ${dMonth(i.endOn)}`);
      await c.log({
        title: `${r.name.split(",")[0]} off-hire date changed`, sub: `Hire ${r.code}`, short: `${r.shortName} off-hire moved`, before: dMonth(r.endOn), after: dMonth(i.endOn), kind: "changed", area: "Rentals", entity: "rental", entityId: r.id,
        detail: {
          recordSub: `Hire ${r.code}, ${con.name}`, reason: i.reason ?? undefined,
          rows: [{ what: "Planned off-hire", before: dMonthYear(r.endOn), after: dMonthYear(i.endOn) }, { what: "Planned days", before: a.days, after: b.days }, { what: "Planned cost", before: a.cost, after: b.cost }],
          undo: { action: "rental.extend", payload: { id: r.id, endOn: r.endOn }, label: "Put old date back" },
        },
      });
      if (sh) await mirror(c, sh, r.id);
    },
  }),
  /** Asks for a hire to end. A shared one goes straight to the other company, the rest by email. */
  "rental.offhire": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, to: z.string().trim().max(200).default(""), message: text("the message", 5000), on: day("the last day to be charged").nullish() }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire");
      over(r, c.on);
      const con = await find(c, "contractors", r.contractorId, "The contractor"), sh = await shareOf(c, r);
      await c.tx.rentals.set({ id: r.id }, { offHireAskedAt: c.at });
      if (sh?.agreed) {
        if (!i.on) throw new Refuse("Fill in the last day to be charged");
        const out = await propose(actorOf(c, r.side), sh, { kind: "offhire", from: i.on, note: i.message });
        return { asked: !out.agreed };
      }
      if (!i.to) throw new Refuse("Fill in who it goes to");
      await c.hist("rental", r.id, "Off-hire requested");
      await c.log({ title: `${r.name.split(",")[0]} off-hire requested`, sub: `Hire ${r.code}, sent to ${con.name}`, short: `${r.shortName} off-hire requested`, before: "On hire", after: "Off-hire requested", kind: "changed", area: "Rentals", entity: "rental", entityId: r.id });
      c.mail({ to: con.contactEmail ? `${i.to} <${con.contactEmail}>` : i.to, subject: `Off-hire request, ${r.name}${r.serial ? ` (${r.serial})` : ""}`, body: i.message, entity: "rental", entityId: r.id });
    },
  }),
  "rental.returned": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, on: day("the return date") }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire");
      over(r, c.on);
      if (i.on < r.startOn) throw new Refuse("The return date is before the start date");
      if (i.on > c.on) throw new Refuse("The return date is in the future");
      const sh = await shareOf(c, r);
      if (sh?.agreed) { const out = await propose(actorOf(c, r.side), sh, { kind: "offhire", from: i.on }); return { asked: !out.agreed }; }
      await endHire(c, r.id, i.on, `Returned on ${dMonth(i.on)}`);
      await c.log({ title: `${r.name.split(",")[0]} returned`, sub: `Hire ${r.code}`, short: `${r.shortName} returned`, before: "On hire", after: `Returned ${dMonth(i.on)}`, kind: "changed", area: "Rentals", entity: "rental", entityId: r.id });
      if (sh) await mirror(c, sh, r.id);
    },
  }),
  /** Standby, breakdown or working days. Without a last day it goes on until someone says otherwise. */
  "rental.days": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, type: z.enum(["standby", "breakdown", "working"]), from: day("the first day"), to: day("the last day").nullish(), reason: maybe(500) }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire"), to = i.to || OPEN_END;
      if (r.cancelledAt) throw new Refuse("This hire was cancelled");
      if (i.from < r.startOn) throw new Refuse(`The hire only started on ${dMonthYear(r.startOn)}`);
      if (to < i.from) throw new Refuse("The last day is before the first");
      if (i.from > c.on || (i.to && i.to > c.on)) throw new Refuse("These days are still to come");
      if (r.returnedOn && i.from > r.returnedOn) throw new Refuse(`The hire ended on ${dMonthYear(r.returnedOn)}`);
      const s = { kind: i.type, from: i.from, to, dayRate: null, standbyRate: null };
      return change(c, r, { ...s, note: i.reason }, { title: `${r.name.split(",")[0]} days changed`, short: `${r.shortName}: ${stepText(s, r.currency).toLowerCase()}`, before: money(hireCost(r, c.on).cost, r.currency), after: money(hireCost({ ...r, ...applied(r, s) }, c.on).cost, r.currency) });
    },
  }),
  "rental.rate": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, from: day("the first day"), dayRate: amount("the day rate"), standbyRate: rate("The standby rate").nullish(), reason: maybe(500) }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire");
      over(r, c.on);
      if (i.from < r.startOn) throw new Refuse(`The hire only started on ${dMonthYear(r.startOn)}`);
      const s = { kind: "rate" as const, from: i.from, to: i.from, dayRate: Math.round(i.dayRate), standbyRate: i.standbyRate ?? null };
      return change(c, r, { ...s, note: i.reason }, { title: `${r.name.split(",")[0]} rate changed`, short: `${r.shortName}: ${stepText(s, r.currency)}`, before: `${money(r.rates.at(-1)?.dayRate ?? r.dayRate, r.currency)} a day`, after: `${money(s.dayRate, r.currency)} a day from ${dMonth(i.from)}` });
    },
  }),
  "rental.cancel": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, reason: text("why", 500) }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The hire");
      over(r, c.on);
      if (r.startOn <= c.on) throw new Refuse("It has already started. Mark it as returned instead.");
      const sh = await shareOf(c, r);
      if (sh) await stopShare(c, sh, `The hire was cancelled. ${i.reason}`);
      await c.tx.rentals.set({ id: r.id }, { cancelledAt: c.at });
      await c.hist("rental", r.id, "Cancelled before it started");
      await c.log({ title: `${r.name.split(",")[0]} cancelled`, sub: `Hire ${r.code}`, short: `${r.shortName} cancelled`, before: `Planned from ${dMonth(r.startOn)}`, after: "Cancelled", kind: "removed", area: "Rentals", entity: "rental", entityId: r.id, detail: { reason: i.reason } });
    },
  }),
};
/** Equipment goes out once at a time, and only with a valid certificate. */
export async function free(c: Ctx, equipmentId: number, startOn: string, endOn: string, skip?: number) {
  const e = await find(c, "equipment", equipmentId, "The equipment");
  if (e.retiredAt) throw new Refuse(`${e.name} is not in use any more`);
  if (e.certificateOn && e.certificateOn < (startOn > c.on ? startOn : c.on)) throw new Refuse(`The certificate of ${e.name} ${e.certificateOn < c.on ? "expired" : "expires"} on ${dMonthYear(e.certificateOn)}. Renew it before it goes out.`);
  const out = (await c.tx.rentals.find({ companyId: c.companyId, equipmentId })).find((r) => r.id !== skip && !r.cancelledAt && r.startOn <= endOn && (r.returnedOn ?? "9999") >= startOn && (r.returnedOn !== null || r.endOn >= startOn || r.endOn < c.on));
  if (out) throw new Refuse(`${e.name} is already out on ${out.code}, ${out.returnedOn ? `until ${dMonth(out.returnedOn)}` : `planned until ${dMonth(out.endOn)}`}`);
  return e;
}
export async function stopShare(c: Ctx, sh: ShareRow, why: string) {
  const a = actorOf(c, sh.inId === c.companyId ? "in" : "out");
  await c.tx.shares.set({ id: sh.id }, { status: "stopped", stoppedAt: c.at, stoppedBy: c.s.company.name });
  for (const x of await c.tx.shareSteps.find({ shareId: sh.id, status: "open" })) await c.tx.shareSteps.set({ id: x.id }, { status: "withdrawn", answeredAt: c.at, reason: "Sharing stopped" });
  await c.tx.shareKeys.remove({ shareId: sh.id });
  await tellOther(a, { ...sh, guest: null }, { key: `${sh.id}:stop`, title: `${c.s.company.name} stopped sharing ${sh.item}`, sub: `${why} You keep what was agreed so far, and can change your own record from now on.` });
}
