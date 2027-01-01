import { APP_NAME } from "@/lib/app";
import { email, id, maybe, Refuse, text, touch, z } from "@/actions/engine";
import { newCompany } from "@/actions/new-company";
import { give, newReference, tellPayers } from "@/billing/bills";
import { keyOf } from "@/billing/keys";
import { desks } from "@/billing/providers";
import { readPlan, savePlan, standingOf } from "@/billing/state";
import { getDb, type DB, type Row } from "@/db";
import { tables, type Card, type TableName } from "@/db/schema";
import { now, today } from "@/lib/clock";
import { addDays, dayNumber, dMonthYear, moment } from "@/lib/dates";
import { firstWord, money, plural } from "@/lib/format";
import { appUrl, mailbox, post, sendNow, why, type Mail } from "@/lib/mail";
import { tellOwners } from "@/lib/owner-room";
import { NOTICE, standing, standingWords } from "@/lib/plan";
import { checkPassword, hashPassword, newToken, tokenId } from "@/lib/passwords";
import { dropCompanyFiles } from "@/lib/storage";
import type { Owner } from "./auth";

type Ctx = {
  tx: DB; o: Owner; at: Date;
  /** The owner's own log. */
  log(title: string, sub?: string, companyId?: number | null): Promise<unknown>;
  /** The same act in the company's activity log, so its people can always see what was done to them. */
  inCompany(companyId: number, e: { title: string; before: string | null; after: string; kind: "added" | "changed" | "removed"; userId?: number }): Promise<void>;
  mail(m: Mail): void;
};
type Def<S extends z.ZodType> = { input: S; run(c: Ctx, i: z.output<S>): Promise<unknown> };
const act = <S extends z.ZodType>(d: Def<S>) => d as unknown as Def<z.ZodType>;
const HOUR = 3600000;
/** In kobo or cents. */
const price = z.number({ error: "Type an amount" }).int("Type an amount").min(100, "The amount is too small").max(1e11, "The amount is too large");
const days = (what: string, most: number) => z.number({ error: `Type the number of ${what}` }).int(`Type a whole number of ${what}`).min(0, `Type the number of ${what}`).max(most, `Use at most ${most} ${what}`);

const company = async (tx: DB, id: number) => { const c = await tx.companies.one({ id }); if (!c) throw new Refuse("This company is not here any more", 404); return c; };
async function person(tx: DB, id: number) {
  const u = await tx.users.one({ id });
  if (!u) throw new Refuse("This person is not here any more", 404);
  return { u, co: await company(tx, u.companyId) };
}
/** A link to join, or to choose a new password. An older one stops working. */
async function link(c: Ctx, u: Row<"users">, co: Row<"companies">) {
  const token = newToken(), kind = u.passwordHash ? "reset" : "invite";
  await c.tx.tokens.remove({ userId: u.id, kind });
  await c.tx.tokens.add({ id: tokenId(token), kind, userId: u.id, expiresAt: new Date(Date.now() + (kind === "reset" ? HOUR : 7 * 24 * HOUR)) });
  const url = `${appUrl()}/${kind === "reset" ? "reset" : "join"}/${token}`, hello = `Hello ${firstWord(u.name)},\n\n`;
  c.mail({ companyId: co.id, to: `${u.name} <${u.email}>`, entity: "user", entityId: u.id, ...(kind === "reset"
    ? { subject: `Choose a new ${APP_NAME} password`, body: `${hello}Choose a new password here. The link works for one hour.\n${url}\n\nIf you did not ask for this, you can ignore it.\n\n${APP_NAME}` }
    : { subject: `Your ${APP_NAME} account for ${co.name}`, body: `${hello}${co.name} is ready on ${APP_NAME}, and you are its ${u.role.toLowerCase()}.\n\nChoose a password here. The link works for seven days.\n${url}\n\n${APP_NAME}` }) });
  // With a mailbox it goes straight to them, and nobody else needs to hold it.
  return { name: u.name, email: u.email, kind, link: mailbox() ? null : url };
}
const lastAdmin = async (tx: DB, u: Row<"users">) => u.role === "Super admin" && u.status === "active" && (await tx.users.count({ companyId: u.companyId, role: "Super admin", status: "active" })) === 1;

const all: Record<string, Def<z.ZodType>> = {
  "company.add": act({
    input: z.object({ name: text("the company name", 80), field: text("the field or asset", 80), site: text("the first site", 60), currencies: z.array(z.enum(["USD", "NGN"])).min(1, "Pick at least one currency"), person: text("the name of their super admin", 80), email }),
    async run(c, i) {
      if (await c.tx.users.one({ email: i.email })) throw new Refuse("This email already has an account");
      const { co, user } = await newCompany(c.tx, i, { name: i.person, email: i.email, invited: true });
      await c.log(`${co.name} added`, `${user.name} is its super admin`, co.id);
      return { id: co.id, ...(await link(c, user, co)) };
    },
  }),
  "company.pause": act({
    input: z.object({ id, why: maybe(200) }),
    async run(c, i) {
      const co = await company(c.tx, i.id);
      if (co.pausedAt) throw new Refuse(`${co.name} is already paused`);
      await c.tx.companies.set({ id: co.id }, { pausedAt: c.at, pausedWhy: i.why });
      await c.inCompany(co.id, { title: "Access was paused", before: "Active", after: "Paused", kind: "changed" });
      await c.log(`${co.name} paused`, i.why ?? "No reason given", co.id);
    },
  }),
  "company.resume": act({
    input: z.object({ id }),
    async run(c, i) {
      const co = await company(c.tx, i.id);
      if (!co.pausedAt) throw new Refuse(`${co.name} is not paused`);
      await c.tx.companies.set({ id: co.id }, { pausedAt: null, pausedWhy: null });
      await c.inCompany(co.id, { title: "Access was opened again", before: "Paused", after: "Active", kind: "changed" });
      await c.log(`${co.name} opened again`, "", co.id);
    },
  }),
  "company.note": act({
    input: z.object({ id, note: z.string().trim().max(4000, "Keep the note under 4,000 characters"), was: z.string() }),
    async run(c, i) {
      const co = await company(c.tx, i.id), had = await c.tx.clientNotes.one({ id: co.id });
      if ((had?.note ?? "") !== i.was && had?.note !== i.note) throw new Refuse(`${had?.by ?? "Another owner"} changed this note while you were typing. Copy your text, then open the page again.`, 409);
      await c.tx.clientNotes.put({ id: co.id }, { note: i.note, by: c.o.name, at: c.at });
    },
  }),
  "person.link": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.status === "removed") throw new Refuse(`${u.name} has no access. Restore it first.`);
      const out = await link(c, u, co);
      await c.tx.signInAttempts.remove({ email: u.email });
      await c.inCompany(co.id, { title: out.kind === "reset" ? `A new password link was made for ${u.name}` : `${u.name} was invited again`, before: null, after: "Link made", kind: "changed", userId: u.id });
      await c.log(out.kind === "reset" ? `Password link for ${u.name}` : `Invite for ${u.name}`, co.name, co.id);
      return out;
    },
  }),
  "person.admin": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.role === "Super admin") throw new Refuse(`${u.name} is already a super admin`);
      if (u.status !== "active") throw new Refuse(`${u.name} cannot sign in yet`);
      await c.tx.users.set({ id: u.id }, { role: "Super admin", siteId: null });
      await c.inCompany(co.id, { title: `${u.name}'s role changed`, before: u.role, after: "Super admin", kind: "changed", userId: u.id });
      await c.log(`${u.name} made super admin`, co.name, co.id);
    },
  }),
  "person.signOut": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      await c.tx.sessions.remove({ userId: u.id });
      await c.inCompany(co.id, { title: `${u.name} was signed out everywhere`, before: null, after: "Signed out", kind: "changed", userId: u.id });
      await c.log(`${u.name} signed out everywhere`, co.name, co.id);
    },
  }),
  "person.remove": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.status === "removed") throw new Refuse(`${u.name} already has no access`);
      if (await lastAdmin(c.tx, u)) throw new Refuse(`${u.name} is the only super admin of ${co.name}. Make someone else super admin first, or pause the company.`);
      await c.tx.sessions.remove({ userId: u.id });
      await c.tx.tokens.remove({ userId: u.id });
      await c.tx.users.set({ id: u.id }, { status: "removed", removedAt: c.at });
      await c.inCompany(co.id, { title: `${u.name} lost access`, before: u.status === "invited" ? "Invited" : "Active", after: "Access removed", kind: "removed", userId: u.id });
      await c.log(`${u.name} lost access`, co.name, co.id);
    },
  }),
  "person.restore": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.status !== "removed") throw new Refuse(`${u.name} already has access`);
      await c.tx.users.set({ id: u.id }, { status: u.passwordHash ? "active" : "invited", removedAt: null });
      await c.inCompany(co.id, { title: `${u.name} has access again`, before: "Access removed", after: u.passwordHash ? "Active" : "Invited", kind: "added", userId: u.id });
      await c.log(`${u.name} has access again`, co.name, co.id);
    },
  }),
  "letter.done": act({
    input: z.object({ id, done: z.boolean() }),
    async run(c, i) { if (!(await c.tx.messages.set({ id: i.id, companyId: null }, { doneAt: i.done ? c.at : null }))) throw new Refuse("This message is not here any more", 404); },
  }),
  "mail.again": act({
    input: z.object({ id }),
    async run(c, i) {
      const m = await c.tx.messages.one({ id: i.id });
      if (!m) throw new Refuse("This email is not here any more", 404);
      if (!mailbox()) throw new Refuse("No mailbox is connected yet, so nothing can go out");
      if (m.status !== "failed" || m.lostFiles) throw new Refuse("This email cannot be sent again");
      await c.tx.messages.set({ id: m.id }, { status: "waiting", tries: 0, error: null, nextAt: new Date() });
      await c.log("Email sent again", `To ${m.to}`, m.companyId);
      return { go: true };
    },
  }),
  "notice.add": act({
    input: z.object({ text: text("what it should say", 240), tone: z.enum(["blue", "yellow", "red"]), companyId: id.nullable(), until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "The last day is not a real date").nullable(), email: z.boolean() }),
    async run(c, i) {
      const co = i.companyId ? await company(c.tx, i.companyId) : null, until = i.until ? new Date(+moment(i.until) + 24 * HOUR) : null;
      if (until && until <= c.at) throw new Refuse("The last day has already passed");
      const n = await c.tx.notices.add({ text: i.text, tone: i.tone, companyId: i.companyId, at: c.at, by: c.o.name, until });
      const to = co ? [co] : await c.tx.companies.find({ pausedAt: null });
      if (i.email) for (const u of await c.tx.users.find({ companyId: { $in: to.map((x) => x.id) }, role: "Super admin", status: "active" })) c.mail({ companyId: u.companyId, to: `${u.name} <${u.email}>`, subject: `A notice about ${APP_NAME}`, body: `Hello ${firstWord(u.name)},\n\n${i.text}\n\n${APP_NAME}` });
      await stirAll(c.tx, to.map((x) => x.id));
      await c.log(`Notice for ${co?.name ?? "every company"}`, i.text, i.companyId);
      return { id: n.id };
    },
  }),
  "notice.end": act({
    input: z.object({ id }),
    async run(c, i) {
      const n = await c.tx.notices.take({ id: i.id, endedAt: null }, { endedAt: c.at });
      if (!n) throw new Refuse("This notice has already ended");
      await stirAll(c.tx, n.companyId ? [n.companyId] : (await c.tx.companies.find({})).map((x) => x.id));
      await c.log("Notice ended", n.text, n.companyId);
    },
  }),
  "billing.plan": act({
    input: z.object({ ngn: price, usd: price.nullable(), trialDays: days("free days", 90), graceDays: days("days after the end", 60) }),
    async run(c, i) {
      const p = await readPlan(c.tx), changed = i.ngn !== p.ngn || i.usd !== p.usd, on = today();
      // Two changes in one week: the lowest price still counts until the first promise has run out.
      const still = !!p.changedOn && on < addDays(p.changedOn, NOTICE), old = (was: number | null, before: number | null) => (still && was && before ? Math.min(was, before) : was);
      await savePlan(c.tx, { ...i, ...(changed ? { oldNgn: old(p.ngn, p.oldNgn), oldUsd: old(p.usd, p.oldUsd), changedOn: on } : {}) });
      const say = `${money(i.ngn, "NGN")}${i.usd ? ` or ${money(i.usd, "USD")}` : ""} a month`;
      await c.log(changed ? "Price changed" : "Billing terms changed", `${say}, ${plural(i.trialDays, "free day")}, ${plural(i.graceDays, "day")} after the end`);
      if (changed && p.startedOn) for (const co of await c.tx.companies.find({ pausedAt: null })) {
        if ((await c.tx.billing.one({ id: co.id }))?.free) continue;
        await tellPayers(c.tx, co, () => ({ subject: `The price of ${APP_NAME} is changing`, heading: `${APP_NAME} now costs ${money(i.ngn, "NGN")} a month`, text: `It was ${money(p.ngn, "NGN")}. This is for your whole company, however many people use it. What you already paid for stays as it is.${i.ngn > p.ngn ? ` A renewal before ${dMonthYear(addDays(on, NOTICE))} is still charged at the old price.` : ""}`, button: "Open billing" }));
      }
      await stirAll(c.tx, (await c.tx.companies.find({})).map((x) => x.id));
      return { go: true };
    },
  }),
  "billing.start": act({
    input: z.object({ tell: z.boolean() }),
    async run(c, i) {
      const p = await readPlan(c.tx), on = today(), end = addDays(on, p.trialDays);
      if (p.startedOn) throw new Refuse("Charging has already started");
      await savePlan(c.tx, { startedOn: on });
      const list = await c.tx.companies.find({});
      for (const co of list) {
        const own = await c.tx.billing.one({ id: co.id });
        // Nobody is asked for money without the free days, also when charging was off for a while.
        if (!own || (!own.trialEndsOn || own.trialEndsOn < end)) await c.tx.billing.put({ id: co.id }, { trialEndsOn: end, told: [] });
        if (i.tell && !own?.free && !co.pausedAt) await tellPayers(c.tx, co, () => ({ subject: `${APP_NAME} will cost ${money(p.ngn, "NGN")} a month`, heading: `You have ${plural(p.trialDays, "free day")} from today`, text: `After ${dMonthYear(own?.paidUntil && own.paidUntil > end ? own.paidUntil : end)} ${APP_NAME} costs ${money(p.ngn, "NGN")} a month for your whole company, however many people use it. You can pay on the Billing page, now or later. Paying early never loses a day.`, button: "Open billing" }));
      }
      await stirAll(c.tx, list.map((x) => x.id));
      await c.log("Charging started", `${money(p.ngn, "NGN")} a month, after ${plural(p.trialDays, "free day")}`);
      return { go: true };
    },
  }),
  "billing.stop": act({
    input: z.object({}),
    async run(c) {
      if (!(await readPlan(c.tx)).startedOn) throw new Refuse("Charging has already stopped");
      await savePlan(c.tx, { startedOn: null });
      await stirAll(c.tx, (await c.tx.companies.find({})).map((x) => x.id));
      await c.log("Charging stopped", "Nobody pays and nobody is read-only");
    },
  }),
  "billing.record": act({
    input: z.object({ id, months: z.number().int().min(1, "Pick how many months it pays for").max(24, "Record at most 24 months at once"), amount: price, currency: z.enum(["NGN", "USD"]), how: text("how it was paid", 40), note: maybe(200), key: z.string().uuid() }),
    async run(c, i) {
      const co = await company(c.tx, i.id), { state } = await standingOf(c.tx, co.id);
      if (state === "off") throw new Refuse("Start charging first. Until then nobody has to pay.");
      if (state === "free") throw new Refuse(`${co.name} is free of charge`);
      // The form sends the same key when it is sent twice.
      if (await c.tx.charges.one({ key: `hand:${i.key}` })) throw new Refuse("This payment is already recorded", 409);
      const x = await c.tx.charges.add({ companyId: co.id, company: co.name, reference: newReference(), key: `hand:${i.key}`, provider: "manual", kind: "manual", amount: i.amount, currency: i.currency, months: i.months, status: "paid", at: c.at, paidAt: c.at, by: c.o.name, how: i.how, note: i.note });
      const done = await give(c.tx, x, null);
      await c.log(`Payment from ${co.name} recorded`, `${money(i.amount, i.currency)}, ${i.how}`, co.id);
      return { go: true, until: done.until };
    },
  }),
  "billing.undo": act({
    input: z.object({ id }),
    async run(c, i) {
      const x = await c.tx.charges.take({ id: i.id, provider: "manual", status: "paid" }, { status: "refunded" });
      if (!x) throw new Refuse("Only a payment recorded by hand can be taken back here");
      await c.tx.charges.set({ id: x.id }, { refunded: x.amount });
      const own = await c.tx.billing.one({ id: x.companyId });
      // Later payments joined on to this one, so then only the end date can be corrected by hand.
      const moved = !!own && !!x.from && own.paidUntil === x.until, back = moved ? addDays(x.from!, -1) : null;
      if (moved) await c.tx.billing.set({ id: own.id }, { paidUntil: own.trialEndsOn && back! <= own.trialEndsOn ? null : back, told: [] });
      if (own) await c.inCompany(own.id, { title: `A payment for ${APP_NAME} was taken back`, before: x.until ? `Paid until ${dMonthYear(x.until)}` : null, after: back ? `Until ${dMonthYear(back)}` : "Taken back", kind: "changed" });
      await c.log(`Payment from ${x.company} taken back`, money(x.amount, x.currency), own ? x.companyId : null);
      return { moved };
    },
  }),
  "billing.until": act({
    input: z.object({ id, until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "The last day is not a real date") }),
    async run(c, i) {
      const co = await company(c.tx, i.id), { state, until, own } = await standingOf(c.tx, co.id), on = today();
      if (state === "off" || state === "free") throw new Refuse(`${co.name} does not have to pay, so there is no end to move`);
      if (i.until < on) throw new Refuse("The last day has already passed");
      if (i.until > addDays(on, 1100)) throw new Refuse("Pick a day within the next three years");
      const paid = !!own?.paidUntil && own.paidUntil === until;
      await c.tx.billing.put({ id: co.id }, paid ? { paidUntil: i.until, day: dayNumber(addDays(i.until, 1)), trialEndsOn: null, told: [] } : { trialEndsOn: i.until, paidUntil: null, told: [] });
      await c.inCompany(co.id, { title: "The end of the paid time was moved", before: until && dMonthYear(until), after: dMonthYear(i.until), kind: "changed" });
      await c.log(`${co.name} runs until ${dMonthYear(i.until)}`, until ? `It was ${dMonthYear(until)}` : "", co.id);
    },
  }),
  "billing.free": act({
    input: z.object({ id, free: z.boolean() }),
    async run(c, i) {
      const co = await company(c.tx, i.id), p = await readPlan(c.tx), own = await c.tx.billing.one({ id: co.id }), on = today();
      if (!!own?.free === i.free) throw new Refuse(i.free ? `${co.name} is already free of charge` : `${co.name} already pays like everyone`);
      const then = standing(p, own ? { ...own, free: false } : null, on);
      // Back to paying: with free days again when nothing is left, and never by charging an old card.
      await c.tx.billing.put({ id: co.id }, { free: i.free, card: null, told: [], ...(!i.free && (!then.until || then.until < addDays(on, p.trialDays)) ? { trialEndsOn: addDays(on, p.trialDays) } : {}) });
      await c.inCompany(co.id, { title: i.free ? `${APP_NAME} is free of charge` : `${APP_NAME} is no longer free of charge`, before: standingWords(standing(p, own, on)), after: i.free ? "Free of charge" : `Free until ${dMonthYear(standing({ ...p, startedOn: p.startedOn ?? on }, (await c.tx.billing.one({ id: co.id }))!, on).until!)}`, kind: "changed" });
      await c.log(i.free ? `${co.name} is free of charge` : `${co.name} pays again`, "", co.id);
      return { forget: own?.card ?? null };
    },
  }),
  "me.name": act({ input: z.object({ name: text("your name", 80) }), async run(c, i) { await c.tx.owners.set({ id: c.o.id }, { name: i.name }); } }),
  "me.password": act({
    input: z.object({ old: z.string().max(200), word: z.string().min(12, "Use at least 12 characters for the new password").max(200, "This password is too long") }),
    async run(c, i) {
      const me = await c.tx.owners.one({ id: c.o.id }), key = `owner:${c.o.email}`;
      if (!me || !(await checkPassword(i.old, me.passwordHash))) throw new Refuse("Your current password is not right");
      await c.tx.owners.set({ id: me.id }, { passwordHash: await hashPassword(i.word) });
      // Every other device has to sign in with the new one.
      for (const s of await c.tx.ownerSessions.find({ ownerId: me.id })) if (s.id !== c.o.session) await c.tx.ownerSessions.remove({ id: s.id });
      await c.tx.signInAttempts.remove({ email: key });
      await c.log("Chose a new password", "Owners");
    },
  }),
  "owner.add": act({
    input: z.object({ name: text("their name", 80), email }),
    async run(c, i) {
      if (await c.tx.owners.one({ email: i.email })) throw new Refuse("This address already has an owner account");
      const token = newToken(), url = `${appUrl()}/owner/start/${token}`;
      await c.tx.ownerLinks.remove({ email: i.email, ownerId: null });
      await c.tx.ownerLinks.add({ id: tokenId(token), name: i.name, email: i.email, expiresAt: new Date(Date.now() + 48 * HOUR) });
      c.mail({ companyId: null, to: `${i.name} <${i.email}>`, subject: `${c.o.name} asked you to help run ${APP_NAME}`, body: `Hello ${firstWord(i.name)},\n\nThis gives you an owner account, which reaches every company on ${APP_NAME}. The link works for two days.\n${url}\n\nIf you did not expect this, ignore it.\n\n${APP_NAME}` });
      await c.log(`${i.name} invited as an owner`, i.email);
      return { name: i.name, email: i.email, kind: "owner", link: mailbox() ? null : url };
    },
  }),
  "owner.remove": act({
    input: z.object({ id }),
    async run(c, i) {
      if (i.id === c.o.id) throw new Refuse("You cannot remove yourself");
      const o = await c.tx.owners.one({ id: i.id });
      if (!o) throw new Refuse("This owner is not here any more", 404);
      await c.tx.owners.remove({ id: o.id });
      await c.tx.ownerSessions.remove({ ownerId: o.id });
      await c.tx.ownerLinks.remove({ ownerId: o.id });
      await c.tx.tokens.remove({ userId: o.id, kind: "owner" });
      await c.log(`${o.name} is no longer an owner`, o.email);
    },
  }),
};
/** Asks the provider to forget a card as well. Our own copy is already gone, so nothing can be charged if this fails. */
const forget = async (card: Card) => { if (keyOf(card.provider)?.live === card.live) await desks[card.provider].forget(card).catch((e) => console.error("The provider did not forget the card:", (e as Error).message)); };
/** Open pages of these companies read their records again. */
async function stirAll(tx: DB, ids: number[]) { for (const id of ids) await touch(tx, id, { by: null, who: APP_NAME }); }

export async function runOwner(o: Owner, name: string, payload: unknown): Promise<{ result: unknown; mail?: "kept" | "waiting" }> {
  if (name === "company.delete") return { result: await deleteCompany(o, payload) };
  if (name === "mail.test") return { result: await testMail(o) };
  const def = Object.hasOwn(all, name) ? all[name] : undefined;
  if (!def) throw new Refuse("This action does not exist", 404);
  const read = def.input.safeParse(payload);
  if (!read.success) throw new Refuse(read.error.issues[0]?.message ?? "Check what you typed");
  const db = await getDb(), at = now();
  const out = await db.transaction(async (tx) => {
    const mails: Mail[] = [];
    const c: Ctx = {
      tx, o, at, mail: (m) => void mails.push(m),
      log: (title, sub = "", companyId = null) => tx.ownerLog.add({ at, ownerId: o.id, who: o.name, title, sub, companyId }),
      async inCompany(companyId, { userId, ...e }) {
        // `user` makes open pages check whether they may stay open.
        await touch(tx, companyId, { by: null, who: APP_NAME, entity: "user", entityId: userId ?? null });
        await tx.activity.add({ companyId, at, who: APP_NAME, whoSub: "Support", sub: userId ? "Team" : "Settings", short: e.title, area: userId ? "Team" : "Settings", entity: userId ? "user" : "settings", entityId: userId ?? null, ...e });
      },
    };
    const result = (await def.run(c, read.data)) ?? null;
    await tellOwners(tx);
    const again = !!result && typeof result === "object" && "go" in result;
    return { result, mail: mails.length ? await post(tx, mails) : again ? ("waiting" as const) : undefined };
  });
  // Its code only works on the server, so it goes no further than here.
  if (out.result && typeof out.result === "object" && "forget" in out.result) { if (out.result.forget) await forget(out.result.forget as Card); return { ...out, result: null }; }
  return out;
}

/** Records about how the app is run. They stay when a company goes. */
const KEEP: TableName[] = ["companies", "ownerLog", "plan", "charges"];
/**
 * Removes a company and everything in it, for good. Only a paused company, so nobody is working in it, and only when its
 * name was typed. The company itself goes last: if this stops half way, it is still on the list and can be run again.
 */
async function deleteCompany(o: Owner, payload: unknown) {
  const read = z.object({ id, name: z.string() }).safeParse(payload), db = await getDb();
  if (!read.success) throw new Refuse("Check what you typed");
  const co = await company(db, read.data.id);
  if (!co.pausedAt) throw new Refuse(`Pause ${co.name} first. Then nobody is working in it while it is deleted.`);
  if (read.data.name.trim() !== co.name) throw new Refuse("The name does not match");
  const card = (await db.billing.one({ id: co.id }))?.card;
  const people = await db.users.find({ companyId: co.id }), ids = people.map((u) => u.id);
  await db.sessions.remove({ userId: { $in: ids } });
  await db.tokens.remove({ userId: { $in: ids } });
  await dropCompanyFiles(co.id);
  for (const t of Object.keys(tables) as TableName[]) if (!KEEP.includes(t)) await db.raw.collection(t).deleteMany({ companyId: co.id });
  await db.transaction(async (tx) => {
    await tx.pulse.remove({ id: co.id });
    await tx.clientNotes.remove({ id: co.id });
    await tx.billing.remove({ id: co.id });
    await tx.companies.remove({ id: co.id });
    await tx.ownerLog.add({ at: now(), ownerId: o.id, who: o.name, title: `${co.name} deleted`, sub: `${people.length} ${people.length === 1 ? "person" : "people"}, and all records and files` });
    await tellOwners(tx);
  });
  if (card) await forget(card);
  return null;
}
async function testMail(o: Owner) {
  if (!mailbox()) throw new Refuse("No mailbox is connected yet");
  try { await sendNow({ companyId: null, to: o.email, subject: `${APP_NAME} can send email`, body: `This is a test from your owner dashboard. The mailbox works.\n\n${APP_NAME}` }); } catch (e) { throw new Refuse(why(e)); }
  return { to: o.email };
}
