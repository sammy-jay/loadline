import { action, day, email, find, id, maybe, nextCode, Refuse, text, z, type Ctx } from "./engine";
import { free, shortName } from "./rentals";
import { allow } from "@/lib/limits";
import { APP_NAME } from "@/lib/app";
import { appUrl } from "@/lib/mail";
import { newToken, tokenId } from "@/lib/passwords";
import { addDays, dMonthYear } from "@/lib/dates";
import { firstWord, money, plural } from "@/lib/format";
import { isBilled, ticketAmount } from "@/lib/bills";
import { quoteTotal } from "@/lib/quotes";

const minor = (what: string) => z.number({ error: `${what} must be a number` }).int().min(0, `${what} cannot be below zero`).max(1e13);
const currency = z.enum(["USD", "NGN"]);
export const taxes = z.array(z.object({ name: text("the name of the tax", 40), pct: z.number({ error: "The tax must be a number" }).min(-100).max(100) })).max(5);
const maybeDay = (what: string) => day(what).nullish();
export async function client(c: Ctx, x: number) {
  const con = await find(c, "contractors", x, "The client");
  if (con.side !== "out") throw new Refuse(`${con.name} is not one of your clients`);
  return con;
}
const provides = (c: Ctx) => { if (c.s.side !== "out") throw new Refuse("This belongs to the side of your company that hires out. Switch sides first."); };

export const serviceActions = {
  "equipment.save": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id: id.nullish(), name: text("the equipment"), serial: z.string().trim().max(60).default(""), category: z.string().trim().max(60).default(""), dayRate: minor("The day rate"), standbyRate: minor("The standby rate").nullish(), currency, place: z.string().trim().max(80).default(""), price: minor("The price").nullish(), boughtOn: maybeDay("the day it was bought"), serviceDueOn: maybeDay("the next service"), inspectDueOn: maybeDay("the next inspection"), certificateOn: maybeDay("the last day of the certificate"), note: maybe(1000) }),
    async run(c, { id: old, ...x }) {
      provides(c);
      const i = { ...x, standbyRate: x.standbyRate ?? null, price: x.price ?? null, boughtOn: x.boughtOn ?? null, serviceDueOn: x.serviceDueOn ?? null, inspectDueOn: x.inspectDueOn ?? null, certificateOn: x.certificateOn ?? null };
      if (i.serial) { const same = (await c.tx.equipment.find({ companyId: c.companyId })).find((e) => e.id !== old && e.serial.toLowerCase() === i.serial.toLowerCase()); if (same) throw new Refuse(`${same.code} already has this serial number`); }
      if (!old) {
        const code = (await nextCode(c, "equipment", "EQ", 101, 4))(), e = await c.tx.equipment.add({ ...i, companyId: c.companyId, code });
        await c.log({ title: `${i.name} added`, sub: `Equipment ${code}`, before: null, after: `${money(i.dayRate, i.currency)} a day`, kind: "added", area: "Equipment", entity: "equipment", entityId: e.id });
        return { id: e.id, code };
      }
      const e = await find(c, "equipment", old, "The equipment"), cash = (v: unknown) => money(Number(v), e.currency), when = (v: unknown) => dMonthYear(String(v));
      const LABEL: Record<keyof typeof i, [string, ((v: unknown) => string)?]> = { name: ["Name"], serial: ["Serial number"], category: ["Kind"], dayRate: ["Day rate", cash], standbyRate: ["Standby rate", cash], currency: ["Currency"], place: ["Where it is"], price: ["What it cost", cash], boughtOn: ["Bought on", when], serviceDueOn: ["Next service", when], inspectDueOn: ["Next inspection", when], certificateOn: ["Certificate until", when], note: ["Note"] };
      const m = await c.merge({ title: e.name, entity: "equipment", entityId: e.id }, Object.fromEntries(Object.entries(LABEL).map(([k, [label, say]]) => [k, { label, now: e[k as keyof typeof i], mine: i[k as keyof typeof i], say }]))) as unknown as typeof i;
      const rows = (Object.keys(LABEL) as (keyof typeof i)[]).filter((k) => (e[k] ?? "") !== (m[k] ?? "")).map((k) => { const say = (v: unknown) => (v === null || v === "" ? "Blank" : LABEL[k][1]?.(v) ?? String(v)); return { what: LABEL[k][0], before: say(e[k]), after: say(m[k]) }; });
      if (!rows.length) return { id: e.id, code: e.code };
      await c.tx.equipment.set({ id: e.id }, m);
      await c.log({ title: `${m.name} details changed`, sub: `Equipment ${e.code}`, before: `${rows[0].what}: ${rows[0].before}`, after: `${rows[0].what}: ${rows[0].after}`, kind: "changed", area: "Equipment", entity: "equipment", entityId: e.id, detail: { rows } });
      return { id: e.id, code: e.code };
    },
  }),
  /** Takes equipment out of use, or back in. Its past stays. */
  "equipment.retire": action({
    need: ["Rentals", "Full"], input: z.object({ id, back: z.boolean().default(false) }),
    async run(c, i) {
      const e = await find(c, "equipment", i.id, "The equipment");
      if (!i.back && (await c.tx.rentals.find({ companyId: c.companyId, equipmentId: e.id })).some((r) => !r.cancelledAt && (!r.returnedOn || r.returnedOn > c.on))) throw new Refuse(`${e.name} is still out on hire`);
      await c.tx.equipment.set({ id: e.id }, { retiredAt: i.back ? null : c.at });
      await c.log({ title: `${e.name} ${i.back ? "back in use" : "taken out of use"}`, sub: `Equipment ${e.code}`, before: i.back ? "Out of use" : "In use", after: i.back ? "In use" : "Out of use", kind: i.back ? "added" : "removed", area: "Equipment", entity: "equipment", entityId: e.id });
    },
  }),

  "quote.save": action({
    need: ["Service charges", "Edit"],
    input: z.object({ id: id.nullish(), contractorId: id, title: text("what the quote is for", 120), currency, startOn: day("the start date"), validUntil: day("how long the quote is valid"), note: maybe(2000), taxes: taxes.default([]),
      lines: z.array(z.object({ text: text("what each line is for", 200), equipmentId: id.nullable().default(null), days: z.number().int().min(1, "Each line needs at least one day").max(3650), dayRate: minor("The day rate"), quantity: z.number().int().min(1).max(1000) })).min(1, "Add at least one line").max(50) }),
    async run(c, { id: old, ...i }) {
      provides(c);
      const con = await client(c, i.contractorId);
      for (const l of i.lines) if (l.equipmentId) { await find(c, "equipment", l.equipmentId, "The equipment"); if (l.quantity !== 1) throw new Refuse(`${l.text} is one item, so its quantity is 1`); }
      if (i.validUntil < c.on) throw new Refuse("The quote would already have run out");
      const total = money(quoteTotal(i).total, i.currency);
      if (old) {
        const q = await find(c, "quotes", old, "The quote");
        if (q.status !== "draft") throw new Refuse("This quote was already sent. Make a new one instead.");
        await c.tx.quotes.set({ id: q.id }, i);
        await c.log({ title: `Quote ${q.number} changed`, sub: con.name, before: money(quoteTotal(q).total, q.currency), after: total, kind: "changed", area: "Quotes", entity: "quote", entityId: q.id });
        return { id: q.id, number: q.number };
      }
      const number = (await nextCode(c, "quotes", "QT", 1, 4))(), q = await c.tx.quotes.add({ ...i, companyId: c.companyId, number, by: c.s.user.name });
      await c.log({ title: `Quote ${number} made`, sub: con.name, before: null, after: total, kind: "added", area: "Quotes", entity: "quote", entityId: q.id });
      return { id: q.id, number };
    },
  }),
  "quote.send": action({
    need: ["Service charges", "Edit"], input: z.object({ id, to: email, message: maybe(3000) }),
    async run(c, i) {
      await allow(c.tx, `quote:${c.companyId}`, 60, 60);
      const q = await find(c, "quotes", i.id, "The quote"), con = await client(c, q.contractorId);
      if (q.status !== "draft" && q.status !== "sent") throw new Refuse(`They already ${q.status} this quote`);
      const token = newToken();
      await c.tx.quotes.set({ id: q.id }, { status: "sent", sentAt: c.at, key: tokenId(token) });
      c.mail({ to: con.contactName ? `${con.contactName} <${i.to}>` : i.to, subject: `Quote ${q.number} from ${c.s.company.name}`, entity: "quote", entityId: q.id,
        body: `Hello ${con.contactName ? firstWord(con.contactName) : "there"},\n\n${i.message ?? `Here is our quote for ${q.title}.`}\n\nTotal: ${money(quoteTotal(q).total, q.currency)}. It is valid until ${dMonthYear(q.validUntil)}.\n\nRead it, and accept or say no:\n${appUrl()}/quote/${token}\n\n${c.s.user.name}\n${c.s.company.name}, through ${APP_NAME}` });
      await c.log({ title: `Quote ${q.number} sent`, sub: con.name, before: q.status === "sent" ? "Sent" : "Draft", after: q.status === "sent" ? "Sent again" : "Sent", kind: "changed", area: "Quotes", entity: "quote", entityId: q.id });
    },
  }),
  /** For an answer that came by phone or email. */
  "quote.decide": action({
    need: ["Service charges", "Edit"], input: z.object({ id, accepted: z.boolean() }),
    async run(c, i) {
      const q = await find(c, "quotes", i.id, "The quote");
      if (q.status === "accepted" || q.status === "declined") throw new Refuse(`This quote was already ${q.status}`);
      await c.tx.quotes.set({ id: q.id }, { status: i.accepted ? "accepted" : "declined", decidedAt: c.at, decidedBy: `${c.s.user.name}, for the client` });
      await c.log({ title: `Quote ${q.number} ${i.accepted ? "accepted" : "declined"}`, sub: "Recorded by hand", before: q.status === "draft" ? "Draft" : "Sent", after: i.accepted ? "Accepted" : "Declined", kind: "changed", area: "Quotes", entity: "quote", entityId: q.id });
    },
  }),
  /** Turns an accepted quote into hires. Only once. */
  "quote.hire": action({
    need: ["Rentals", "Edit"], input: z.object({ id, startOn: day("the start date") }),
    async run(c, i) {
      provides(c);
      const q = await find(c, "quotes", i.id, "The quote"), con = await client(c, q.contractorId);
      if (q.status !== "accepted") throw new Refuse("The client has to accept the quote first");
      if (await c.tx.rentals.one({ companyId: c.companyId, quoteId: q.id })) throw new Refuse("This quote is already on hire");
      const code = await nextCode(c, "rentals", "RN", 1001, 4), count = con.countLast ?? c.s.company.countLast, ids: number[] = [];
      let n = 0;
      for (const l of q.lines) for (let k = 0; k < l.quantity; k++) {
        const endOn = addDays(i.startOn, count ? l.days - 1 : l.days), gear = l.equipmentId ? await free(c, l.equipmentId, i.startOn, endOn) : null;
        const r = await c.tx.rentals.add({ companyId: c.companyId, side: "out", code: code(++n), name: l.text, shortName: shortName(l.text), serial: gear?.serial ?? "", contractorId: con.id, startOn: i.startOn, endOn, currency: q.currency, dayRate: l.dayRate, standbyRate: gear?.standbyRate ?? null, equipmentId: gear?.id ?? null, quoteId: q.id });
        await c.hist("rental", r.id, `From quote ${q.number}`);
        ids.push(r.id);
      }
      await c.log({ title: `Quote ${q.number} is now on hire`, sub: con.name, before: "Accepted", after: plural(ids.length, "hire"), kind: "added", area: "Rentals", entity: "quote", entityId: q.id });
      return { ids };
    },
  }),

  "ticket.save": action({
    need: ["Job tickets", "Edit"],
    input: z.object({ id: id.nullish(), contractorId: id, rentalId: id.nullish(), on: day("the day of the work"), site: z.string().trim().max(80).default(""), work: text("what was done", 3000), people: z.array(z.string().trim().min(1).max(80)).max(50).default([]), hours: z.number({ error: "The hours must be a number" }).min(0).max(10000), hourRate: minor("The rate"), extra: minor("The fixed amount"), currency }),
    async run(c, { id: old, ...x }) {
      provides(c);
      const con = await client(c, x.contractorId), i = { ...x, rentalId: x.rentalId ?? null };
      if (i.rentalId) { const r = await find(c, "rentals", i.rentalId, "The hire"); if (r.contractorId !== con.id) throw new Refuse(`${r.code} is for another client`); }
      if (i.on > c.on) throw new Refuse("The day of the work is still to come");
      if (old) {
        const t = await find(c, "tickets", old, "The job ticket");
        if (t.status === "signed") throw new Refuse("This ticket is signed, so it cannot change. Make a correction instead.");
        await c.tx.tickets.set({ id: t.id }, i);
        await c.log({ title: `Job ticket ${t.number} changed`, sub: con.name, before: money(ticketAmount(t), t.currency), after: money(ticketAmount(i), i.currency), kind: "changed", area: "Job tickets", entity: "ticket", entityId: t.id });
        return { id: t.id, number: t.number };
      }
      const number = (await nextCode(c, "tickets", "JT", 1, 4))(), t = await c.tx.tickets.add({ ...i, companyId: c.companyId, number, by: c.s.user.name, at: c.at });
      await c.log({ title: `Job ticket ${number} made`, sub: con.name, before: null, after: money(ticketAmount(i), i.currency), kind: "added", area: "Job tickets", entity: "ticket", entityId: t.id });
      return { id: t.id, number };
    },
  }),
  /** The client signs on the screen. After that nothing on it changes. */
  "ticket.sign": action({
    need: ["Job tickets", "Edit"],
    input: z.object({ id, name: text("the name of who signs", 80), role: z.string().trim().max(80).default(""), image: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/, "Sign in the box first").max(400000, "The signature is too large"), place: maybe(80), sendTo: z.union([z.literal(""), email]).default("") }),
    async run(c, i) {
      const t = await find(c, "tickets", i.id, "The job ticket"), con = await client(c, t.contractorId);
      if (!(await c.tx.tickets.take({ id: t.id, status: "draft" }, { status: "signed", signature: { name: i.name, role: i.role, at: c.at, image: i.image, place: i.place } }))) throw new Refuse("This ticket is already signed");
      await c.log({ title: `Job ticket ${t.number} signed`, sub: con.name, before: "Draft", after: `Signed by ${i.name}`, kind: "changed", area: "Job tickets", entity: "ticket", entityId: t.id });
      if (i.sendTo) c.mail({ to: i.sendTo, subject: `Job ticket ${t.number}, ${c.s.company.name}`, entity: "ticket", entityId: t.id, body: `Hello ${firstWord(i.name)},\n\nYou signed job ticket ${t.number} for ${dMonthYear(t.on)}.\n\nWork: ${t.work}\nHours: ${t.hours}\nAmount: ${money(ticketAmount(t), t.currency)}\n\nIs something not right? Answer this email.\n\n${c.s.user.name}\n${c.s.company.name}` });
    },
  }),
  /** A signed ticket stays as it was. What was wrong goes into a new version, which has to be signed again. */
  "ticket.correct": action({
    need: ["Job tickets", "Edit"], input: z.object({ id }),
    async run(c, i) {
      const t = await find(c, "tickets", i.id, "The job ticket");
      if (t.status !== "signed") throw new Refuse("This ticket is not signed, so you can change it");
      if (t.replacedBy) throw new Refuse("There is already a newer version of this ticket");
      if (isBilled(t.id, await c.tx.invoices.find({ companyId: c.companyId }))) throw new Refuse("This ticket is on an invoice. Cancel the invoice first.");
      const { id: _, signature: __, ...rest } = t, next = await c.tx.tickets.add({ ...rest, version: t.version + 1, replaces: t.id, status: "draft", by: c.s.user.name, at: c.at });
      await c.tx.tickets.set({ id: t.id }, { replacedBy: next.id });
      await c.log({ title: `Correction of job ticket ${t.number} started`, sub: `Version ${next.version}`, before: "Signed", after: "Needs a new signature", kind: "changed", area: "Job tickets", entity: "ticket", entityId: next.id });
      return { id: next.id };
    },
  }),
  "ticket.drop": action({
    need: ["Job tickets", "Edit"], input: z.object({ id }),
    async run(c, i) {
      const t = await find(c, "tickets", i.id, "The job ticket");
      if (t.status === "signed") throw new Refuse("A signed ticket cannot be removed");
      if (t.replaces) await c.tx.tickets.set({ id: t.replaces }, { replacedBy: null });
      await c.tx.tickets.remove({ id: t.id });
      await c.log({ title: `Draft of job ticket ${t.number} removed`, sub: t.work.slice(0, 80), before: money(ticketAmount(t), t.currency), after: "Removed", kind: "removed", area: "Job tickets" });
    },
  }),
};
