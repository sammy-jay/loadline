import { action, day, email, find, id, maybe, Refuse, text, z, type Ctx, type Row } from "./engine";
import { client, taxes } from "./service";
import { touch } from "./touch";
import type { Dispute, InvoiceLine, Side } from "@/db/schema";
import { addTaxes, isBilled, openDays, rangeText, ticketAmount } from "@/lib/bills";
import { addDays, dMonthYear, monthName } from "@/lib/dates";
import { firstWord, money, plural } from "@/lib/format";
import { other } from "@/lib/sides";

type Inv = Row<"invoices">;
const named = (i: Pick<Inv, "number" | "period">) => i.number ?? i.period;
const settledUp = async (c: Ctx, inv: Inv) => inv.amount - (await c.tx.payments.find({ invoiceId: inv.id })).reduce((n, p) => n + p.amount, 0);

/** The same invoice in the books of the other company, as long as the two are still connected. */
async function twinOf(c: Ctx, inv: Inv, con: Row<"contractors">) {
  if (!inv.twin) return null;
  const link = con.linkId ? await c.tx.links.one({ id: con.linkId, status: "open" }) : null, row = await c.tx.invoices.one({ id: inv.twin.invoiceId, companyId: inv.twin.companyId });
  return link && row && row.twin?.companyId === c.companyId && row.twin.invoiceId === inv.id && (link.fromId === inv.twin.companyId || link.toId === inv.twin.companyId) ? row : null;
}
/** Writes in the other company's log and tells them, when the invoice is in their books too. */
async function tellThem(c: Ctx, twin: Inv, e: { title: string; sub: string; before?: string; after?: string; tone?: "red" | "yellow" | "blue" }) {
  await touch(c.tx, twin.companyId, { by: null, who: c.s.company.name, entity: "invoice", entityId: twin.id });
  await c.tx.activity.add({ companyId: twin.companyId, at: c.at, who: c.s.user.name, whoSub: c.s.company.name, title: e.title, sub: e.sub, short: e.title, before: e.before ?? null, after: e.after ?? null, kind: "changed", area: "Payments", entity: "contractor", entityId: twin.contractorId });
  await c.tx.alerts.add({ companyId: twin.companyId, key: `event:bill:${twin.id}:${c.at.getTime()}:${Math.random().toString(36).slice(2, 8)}`, kind: "money", title: e.title, sub: e.sub, href: `/bills/${twin.id}`, tone: e.tone ?? "blue", siteId: null, event: true, by: null, at: new Date() });
}
async function talk(c: Ctx, inv: Inv, twin: Inv | null, text: string) {
  const say = { at: c.at, who: c.s.user.name, company: c.s.company.name, text };
  await c.tx.talks.add({ ...say, companyId: c.companyId, invoiceId: inv.id, mine: true });
  if (twin) await c.tx.talks.add({ ...say, companyId: twin.companyId, invoiceId: twin.id, mine: false });
}
async function open(c: Ctx, x: number) {
  const inv = await find(c, "invoices", x, "The invoice"), con = await find(c, "contractors", inv.contractorId, "The other company");
  if (inv.status === "void") throw new Refuse("This invoice was cancelled");
  return { inv, con, twin: await twinOf(c, inv, con) };
}
/** Takes an agreed amount off, in both books at once. */
async function credit(c: Ctx, inv: Inv, con: Row<"contractors">, twin: Inv | null, amount: number, by: string) {
  const left = await settledUp(c, inv);
  if (amount > inv.amount) throw new Refuse("That is more than the invoice");
  const done = (x: Inv): Dispute => ({ ...(x.dispute ?? { amount, reason: "", by, at: c.at, offer: null }), state: "settled", credit: amount, settledAt: c.at, offer: null });
  await c.tx.invoices.set({ id: inv.id }, { amount: inv.amount - amount, credit: inv.credit + amount, dispute: done(inv) });
  if (twin) await c.tx.invoices.set({ id: twin.id }, { amount: twin.amount - amount, credit: twin.credit + amount, dispute: done(twin) });
  const payer = con.side === "in" ? c.companyId : twin?.companyId;
  if (payer && amount > 0) await c.tx.results.add({ companyId: payer, side: "in", kind: "dispute", title: `${named(inv)}: ${money(amount, con.currency)} taken off after a dispute`, amount, currency: con.currency, on: c.on, who: c.s.user.name, invoiceId: payer === c.companyId ? inv.id : twin!.id });
  await c.log({ title: `Dispute settled, ${con.name}`, sub: `Invoice ${named(inv)}`, before: `${money(left, con.currency)} owed`, after: `${money(left - amount, con.currency)} owed`, kind: "changed", area: "Payments", entity: "contractor", entityId: con.id });
  if (twin) await tellThem(c, twin, { title: `Dispute settled on ${named(twin)}`, sub: `${money(amount, con.currency)} is taken off. Agreed by ${c.s.user.name}, ${c.s.company.name}.`, before: "In dispute", after: "Settled" });
}

export const invoiceActions = {
  /** Drafts an invoice from hire days and signed tickets nobody billed yet. The server works out every amount. */
  "invoice.make": action({
    need: ["Service charges", "Edit"],
    input: z.object({ contractorId: id, to: day("the last day to bill"), rentalIds: z.array(id).max(200), ticketIds: z.array(id).max(200), others: z.array(z.object({ text: text("what the line is for", 200), amount: z.number().int().max(1e13) })).max(50).default([]), taxes: taxes.default([]), note: maybe(2000) }),
    async run(c, i) {
      const con = await client(c, i.contractorId), had = await c.tx.invoices.find({ companyId: c.companyId, contractorId: con.id }), lines: InvoiceLine[] = [];
      if (i.to > c.on) throw new Refuse("The last day to bill is still to come");
      for (const x of new Set(i.rentalIds)) {
        const r = await find(c, "rentals", x, "The hire"), t = { ...r, countLast: r.countLast ?? con.countLast ?? c.s.company.countLast, breakdownPct: r.breakdownPct ?? con.breakdownPct ?? 0 };
        if (r.contractorId !== con.id) throw new Refuse(`${r.code} is for another client`);
        if (r.currency !== con.currency) throw new Refuse(`${r.code} is in another currency than the client. Change one of the two first.`);
        for (const d of openDays(t, had, c.on, i.to)) lines.push({ kind: "hire", text: `${r.name}, ${r.code}`, rentalId: r.id, ticketId: null, from: d.from, to: d.to, days: d.days, amount: d.cost });
      }
      for (const x of new Set(i.ticketIds)) {
        const t = await find(c, "tickets", x, "The job ticket");
        if (t.contractorId !== con.id) throw new Refuse(`${t.number} is for another client`);
        if (t.status !== "signed" || t.replacedBy) throw new Refuse(`${t.number} is not signed, so it cannot be billed`);
        if (isBilled(t.id, had)) throw new Refuse(`${t.number} is already on an invoice`);
        if (t.currency !== con.currency) throw new Refuse(`${t.number} is in another currency than the client`);
        lines.push({ kind: "ticket", text: `Job ticket ${t.number}, ${t.work.split("\n")[0].slice(0, 120)}`, rentalId: t.rentalId, ticketId: t.id, from: t.on, to: t.on, days: null, amount: ticketAmount(t) });
      }
      for (const o of i.others) lines.push({ kind: "other", text: o.text, rentalId: null, ticketId: null, from: null, to: null, days: null, amount: o.amount });
      if (!lines.length) throw new Refuse("Everything here is already on an invoice");
      const sum = addTaxes(lines.reduce((n, l) => n + l.amount, 0), i.taxes);
      if (sum.total <= 0) throw new Refuse("This invoice comes to nothing");
      const inv = await c.tx.invoices.add({ companyId: c.companyId, contractorId: con.id, status: "draft", period: `${monthName(i.to)} ${i.to.slice(0, 4)}`, lines, taxes: sum.taxes, amount: sum.total, dueOn: addDays(c.on, c.s.company.payDays), note: i.note });
      await c.log({ title: `Invoice drafted, ${con.name}`, sub: plural(lines.length, "line"), before: null, after: money(sum.total, con.currency), kind: "added", area: "Payments", entity: "contractor", entityId: con.id });
      return { id: inv.id };
    },
  }),
  /** A person checked it. It gets its number now, so numbers never have holes. */
  "invoice.send": action({
    need: ["Service charges", "Edit"], input: z.object({ id, to: z.union([z.literal(""), email]).default(""), dueOn: day("the due date"), message: maybe(3000) }),
    async run(c, i) {
      const { inv, con } = await open(c, i.id);
      if (inv.status !== "draft") throw new Refuse("This invoice was already sent");
      if (i.dueOn < c.on) throw new Refuse("The due date has already passed");
      const all = await c.tx.invoices.find({ companyId: c.companyId }), ours = new Set((await c.tx.contractors.find({ companyId: c.companyId, side: "out" })).map((x) => x.id));
      const number = `INV-${String(all.filter((x) => ours.has(x.contractorId)).reduce((n, x) => Math.max(n, +(x.number?.match(/^INV-(\d+)$/)?.[1] ?? 0)), 0) + 1).padStart(4, "0")}`;
      let now: Inv = { ...inv, status: "open", number, sentOn: c.on, dueOn: i.dueOn };
      const link = con.linkId ? await c.tx.links.one({ id: con.linkId, status: "open" }) : null, far = link && (link.fromId === c.companyId ? { companyId: link.toId!, partyId: link.toPartyId! } : { companyId: link.fromId, partyId: link.fromPartyId });
      const party = far && (await c.tx.contractors.one({ id: far.partyId, companyId: far.companyId, side: { $ne: "out" } }));
      // It lands in the client's own books too, when they are connected and keep this contract in the same currency.
      if (far && party && party.currency === con.currency) {
        const shares = await c.tx.shares.find({ linkId: link.id }), theirs = (x: number | null) => shares.find((s) => s.outRentalId === x && s.outId === c.companyId)?.inRentalId ?? null;
        const t = await c.tx.invoices.add({ companyId: far.companyId, contractorId: party.id, number, period: inv.period, amount: inv.amount, dueOn: i.dueOn, sentOn: c.on, taxes: inv.taxes, note: i.message, lines: inv.lines.map((l) => ({ ...l, ticketId: null, rentalId: l.rentalId ? theirs(l.rentalId) : null })), twin: { companyId: c.companyId, invoiceId: inv.id } });
        now = { ...now, twin: { companyId: far.companyId, invoiceId: t.id } };
        await tellThem(c, t, { title: `New invoice from ${c.s.company.name}`, sub: `${number}, ${money(inv.amount, con.currency)}, due on ${dMonthYear(i.dueOn)}`, after: money(inv.amount, con.currency) });
      }
      await c.tx.invoices.set({ id: inv.id }, { status: now.status, number, sentOn: c.on, dueOn: i.dueOn, twin: now.twin });
      if (i.to) c.mail({ to: con.contactName ? `${con.contactName} <${i.to}>` : i.to, subject: `Invoice ${number} from ${c.s.company.name}`, entity: "invoice", entityId: inv.id, attachments: [await (await import("@/lib/invoice-pdf")).invoiceFile(now, con, c.s.company)],
        body: `Hello ${con.contactName ? firstWord(con.contactName) : "there"},\n\n${i.message ?? `Invoice ${number} is attached.`}\n\nAmount: ${money(inv.amount, con.currency)}\nDue on: ${dMonthYear(i.dueOn)}\n\n${c.s.user.name}\n${c.s.company.name}` });
      await c.log({ title: `Invoice ${number} sent`, sub: con.name, before: "Draft", after: `${money(inv.amount, con.currency)}, due ${dMonthYear(i.dueOn)}`, kind: "changed", area: "Payments", entity: "contractor", entityId: con.id });
      // Work older than a month is what usually gets forgotten, so that is what counts as recovered.
      for (const l of inv.lines) if (l.to && l.amount > 0 && l.to < addDays(c.on, -30)) await c.tx.results.add({ companyId: c.companyId, side: "out", kind: "billed", title: `${l.text}, ${rangeText({ from: l.from!, to: l.to })}`, amount: l.amount, currency: con.currency, on: c.on, who: c.s.user.name, rentalId: l.rentalId, invoiceId: inv.id });
      return { number, shared: !!now.twin };
    },
  }),
  /** Cancels an invoice. The days and tickets on it can be billed again. */
  "invoice.void": action({
    need: ["Service charges", "Full"], input: z.object({ id, reason: maybe(500) }),
    async run(c, i) {
      const { inv, con, twin } = await open(c, i.id);
      if (con.side === "in" && inv.twin) throw new Refuse(`Only ${con.name} can cancel this invoice. Dispute it instead.`);
      if (inv.status !== "draft" && !i.reason) throw new Refuse("Say why it is cancelled");
      if (await c.tx.payments.one({ invoiceId: inv.id })) throw new Refuse("There is a payment on this invoice already");
      if (twin && (await c.tx.payments.one({ invoiceId: twin.id }))) throw new Refuse(`${con.name} already recorded a payment on it`);
      await c.tx.invoices.set({ id: inv.id }, { status: "void" });
      await c.tx.results.remove({ companyId: c.companyId, invoiceId: inv.id, kind: "billed" });
      if (twin) { await c.tx.invoices.set({ id: twin.id }, { status: "void" }); await tellThem(c, twin, { title: `${c.s.company.name} cancelled invoice ${named(inv)}`, sub: i.reason ?? "", before: money(twin.amount, con.currency), after: "Cancelled" }); }
      await c.log({ title: `Invoice ${inv.number ?? "draft"} cancelled`, sub: con.name, before: money(inv.amount, con.currency), after: "Cancelled", kind: "removed", area: "Payments", entity: "contractor", entityId: con.id, detail: { reason: i.reason ?? undefined } });
    },
  }),
  "invoice.promise": action({
    need: ["Service charges", "Edit"], input: z.object({ id, on: day("the day they promised").nullable() }),
    async run(c, i) {
      const { inv, con } = await open(c, i.id);
      await c.tx.invoices.set({ id: inv.id }, { promisedOn: i.on });
      await c.log({ title: i.on ? `${con.name} promised to pay` : `Promise of ${con.name} taken off`, sub: `Invoice ${named(inv)}`, before: inv.promisedOn ? dMonthYear(inv.promisedOn) : "None", after: i.on ? dMonthYear(i.on) : "None", kind: "changed", area: "Payments", entity: "contractor", entityId: con.id });
    },
  }),
  /** A payment reminder to the client. Someone reads it first, and it goes out once a day at most. */
  "invoice.chase": action({
    need: ["Service charges", "Edit"], input: z.object({ id, to: email, message: text("the message", 5000) }),
    async run(c, i) {
      const { inv, con } = await open(c, i.id);
      if (con.side !== "out" || inv.status === "draft") throw new Refuse("This is not an invoice you sent");
      if ((await settledUp(c, inv)) <= 0) throw new Refuse("This invoice is already paid");
      if (inv.remindedOn === c.on) throw new Refuse("They already had a reminder today");
      await c.tx.invoices.set({ id: inv.id }, { remindedOn: c.on, remindedTo: i.to });
      c.mail({ to: con.contactName ? `${con.contactName} <${i.to}>` : i.to, subject: `Reminder: invoice ${named(inv)}`, body: i.message, entity: "invoice", entityId: inv.id });
      await c.hist("contractor", con.id, `Reminded about ${named(inv)}`);
      await c.log({ title: `Payment reminder sent to ${con.name}`, sub: `Invoice ${named(inv)}`, kind: "added", area: "Payments", entity: "contractor", entityId: con.id });
    },
  }),

  /** The one who has to pay says part of it is wrong. */
  "invoice.dispute": action({
    need: ["Service charges", "Edit"], input: z.object({ id, amount: z.number({ error: "The amount must be a number" }).int().positive("The amount must be more than zero"), reason: text("what is wrong", 2000) }),
    async run(c, i) {
      const { inv, con, twin } = await open(c, i.id);
      if (con.side !== "in") throw new Refuse("Only the one who pays can dispute an invoice");
      if (inv.dispute?.state === "open") throw new Refuse("This invoice is already in dispute");
      if (i.amount > inv.amount) throw new Refuse("That is more than the invoice");
      const dispute: Dispute = { amount: i.amount, reason: i.reason, by: c.s.user.name, at: c.at, state: "open", credit: null, settledAt: null, offer: { amount: i.amount, side: "in", by: c.s.user.name } };
      for (const x of [inv, twin]) if (x) await c.tx.invoices.set({ id: x.id }, { dispute });
      await talk(c, inv, twin, i.reason);
      await c.log({ title: `${named(inv)} disputed, ${con.name}`, sub: `${money(i.amount, con.currency)} of ${money(inv.amount, con.currency)}`, before: "Open", after: "In dispute", kind: "changed", area: "Payments", entity: "contractor", entityId: con.id, detail: { reason: i.reason } });
      if (twin) await tellThem(c, twin, { title: `${c.s.company.name} disputes ${named(twin)}`, sub: `${money(i.amount, con.currency)} of ${money(twin.amount, con.currency)}. ${i.reason}`, before: "Open", after: "In dispute", tone: "red" });
      else if (con.contactEmail) c.mail({ to: `${con.contactName ?? con.name} <${con.contactEmail}>`, subject: `Invoice ${named(inv)}: ${money(i.amount, con.currency)} does not match`, entity: "invoice", entityId: inv.id, body: `Hello ${firstWord(con.contactName ?? "there")},\n\nWe compared invoice ${named(inv)} with our records. ${money(i.amount, con.currency)} does not match.\n\n${i.reason}\n\nPlease send a corrected invoice, or tell us what we are missing.\n\n${c.s.user.name}\n${c.s.company.name}` });
    },
  }),
  /** Says what should be taken off. Zero means: nothing, the invoice is right. */
  "dispute.offer": action({
    need: ["Service charges", "Edit"], input: z.object({ id, amount: z.number().int().min(0), text: maybe(2000) }),
    async run(c, i) {
      const { inv, con, twin } = await open(c, i.id), d = inv.dispute;
      if (d?.state !== "open") throw new Refuse("There is no open dispute on this invoice");
      if (i.amount > inv.amount) throw new Refuse("That is more than the invoice");
      const side = con.side as Side;
      // With nobody on the other end, whoever keeps the books writes down what was agreed.
      if (!twin) { await talk(c, inv, null, i.text ?? `Agreed to take off ${money(i.amount, con.currency)}`); return credit(c, inv, con, null, i.amount, c.s.user.name); }
      if (d.offer && d.offer.side === other(side) && d.offer.amount === i.amount) return credit(c, inv, con, twin, i.amount, c.s.user.name);
      for (const x of [inv, twin]) await c.tx.invoices.set({ id: x.id }, { dispute: { ...d, offer: { amount: i.amount, side, by: c.s.user.name } } });
      await talk(c, inv, twin, `${i.text ? `${i.text} ` : ""}Offer: take off ${money(i.amount, con.currency)}.`);
      await tellThem(c, twin, { title: `${c.s.company.name} offers to take off ${money(i.amount, con.currency)}`, sub: `Invoice ${named(twin)}. ${i.text ?? "Accept it, or make another offer."}`, tone: "yellow" });
      await c.log({ title: `Offer made on ${named(inv)}`, sub: con.name, before: d.offer ? money(d.offer.amount, con.currency) : null, after: money(i.amount, con.currency), kind: "changed", area: "Payments", entity: "contractor", entityId: con.id });
    },
  }),
  "dispute.accept": action({
    need: ["Service charges", "Edit"], input: z.object({ id, amount: z.number().int().min(0) }),
    async run(c, i) {
      const { inv, con, twin } = await open(c, i.id), d = inv.dispute;
      if (d?.state !== "open" || !d.offer) throw new Refuse("There is nothing to accept");
      if (d.offer.side === con.side) throw new Refuse(`${con.name} has to answer your offer`);
      if (d.offer.amount !== i.amount) throw new Refuse("The offer changed while you were looking. Read it again.", 409);
      await talk(c, inv, twin, `Agreed to take off ${money(i.amount, con.currency)}.`);
      await credit(c, inv, con, twin, i.amount, c.s.user.name);
    },
  }),
  "dispute.say": action({
    need: ["Service charges", "Edit"], input: z.object({ id, text: text("your message", 3000) }),
    async run(c, i) {
      const { inv, con, twin } = await open(c, i.id);
      await talk(c, inv, twin, i.text);
      await c.hist("contractor", con.id, `Message about ${named(inv)}`);
      if (twin) await tellThem(c, twin, { title: `${c.s.company.name} wrote about ${named(twin)}`, sub: i.text.slice(0, 200) });
    },
  }),
};
