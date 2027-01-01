import { APP_NAME } from "@/lib/app";
import { randomBytes } from "node:crypto";
import { Refuse, touch } from "@/actions/engine";
import { getDb, type DB, type Row } from "@/db";
import type { Card, PlanRow, Provider } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { now, today } from "@/lib/clock";
import { daysBetween, dMonthYear, local } from "@/lib/dates";
import { firstWord, money, plural } from "@/lib/format";
import { letterOf } from "@/lib/letter";
import { appUrl, post, type Mail } from "@/lib/mail";
import { tellOwners } from "@/lib/owner-room";
import { MONTHS, nextPeriod, priceOf, PROVIDERS, standing, type Standing } from "@/lib/plan";
import { keyOf } from "./keys";
import { Away, desks, providerOf, type Found } from "./providers";
import { readPlan, standingOf } from "./state";

type Charge = Row<"charges">;
const HOUR = 3600000, DAY = 24 * HOUR;
export const newReference = () => `LL-${randomBytes(12).toString("hex")}`;
/** The people of a company who can pay, and so hear about it. */
export const payers = (db: DB, companyId: number) => db.users.find({ companyId, status: "active", role: { $in: ["Super admin", "Finance"] } }, { sort: { id: 1 } });
const months = (n: number) => plural(n, "month");

/** Opens the provider's payment page. The price is always worked out here, never taken from the browser. */
export async function startPayment(s: Session, i: { provider: Provider; months: number; auto: boolean; amount: number }) {
  const db = await getDb(), companyId = s.company.id, { plan, own, state } = await standingOf(db, companyId), key = keyOf(i.provider);
  if (state === "off") throw new Refuse("There is nothing to pay yet");
  if (state === "free") throw new Refuse(`${APP_NAME} is free of charge for your company`);
  if (!key) throw new Refuse(`${PROVIDERS[i.provider].name} is not available right now`);
  if (!MONTHS.includes(i.months)) throw new Refuse("Pick how many months to pay for");
  const price = priceOf(plan, i.provider), amount = price.amount * i.months;
  if (amount !== i.amount) throw new Refuse("The price has just changed. Look at the new amount, then pay.", 409);
  if ((await db.charges.count({ companyId, kind: "checkout", at: { $gt: new Date(+now() - HOUR) } })) >= 12) throw new Refuse("Too many tries in the last hour. Wait a little, then try again.", 429);
  const reference = newReference();
  // Written down before the provider is asked, so no payment can ever arrive that nobody knows about.
  const c = await db.charges.add({ companyId, company: s.company.name, reference, key: reference, provider: i.provider, kind: "checkout", live: key.live, amount, currency: price.currency, months: i.months, auto: i.auto && i.months === 1, at: now(), by: s.user.name, email: s.user.email, lookAt: new Date(+now() + 3 * 60000) });
  try {
    const customer = own?.card?.provider === i.provider && own.card.live === key.live ? own.card.customer : null;
    const page = await desks[i.provider].open(c, { back: `${appUrl()}/billing?paid=${reference}`, cancel: `${appUrl()}/billing`, customer });
    await db.charges.set({ id: c.id }, { pageId: page.pageId });
    return { url: page.url };
  } catch (e) {
    console.error(`Payment ${reference} was not opened:`, (e as Error).message);
    await db.charges.set({ id: c.id, status: "open" }, { status: "lapsed", error: (e as Error).message.slice(0, 200), lookAt: null });
    throw new Refuse(`${PROVIDERS[i.provider].name} did not answer. Nothing was charged. Try again in a moment.`, 502);
  }
}

/** Asks the provider how a payment stands, and acts on the answer. Safe to call as often as you like, from anywhere. */
export async function settle(db: DB, id: number): Promise<Charge | null> {
  const c = await db.charges.one({ id }), p = c && providerOf(c);
  if (!c || !p || c.status === "paid" || c.status === "refunded") return c;
  // Test keys know nothing about real payments, and the other way round.
  if (keyOf(p)?.live !== c.live) return c;
  return act(db, c, await desks[p].look(c));
}
/** Does what the provider's answer asks for. */
async function act(db: DB, c: Charge, found: Found): Promise<Charge | null> {
  if (found.state === "paid") return credit(db, c, found);
  if (found.state === "open") return c;
  if (c.kind === "renewal") return failed(db, c, found.state === "failed" ? found.why : "The card could not be charged");
  await db.charges.set({ id: c.id, status: "open" }, { status: "lapsed", error: found.state === "failed" ? found.why : null, lookAt: null });
  return db.charges.one({ id: c.id });
}

/** Adds what was paid for, once, however many times the news of a payment arrives. */
async function credit(db: DB, c: Charge, f: Extract<Found, { state: "paid" }>): Promise<Charge | null> {
  // Paystack can add its fee on top, so it may be more. It may never be less, another currency or somebody else's payment.
  const wrong = f.reference !== c.reference ? "The provider's answer is about another payment" : f.currency !== c.currency ? `Paid in ${f.currency} instead of ${c.currency}` : !(f.amount >= c.amount) ? `Only ${money(f.amount, c.currency)} arrived instead of ${money(c.amount, c.currency)}` : f.live !== c.live ? "A test payment cannot pay a real bill" : null;
  if (wrong) {
    console.error(`Payment ${c.reference} was not counted: ${wrong}`);
    await db.charges.set({ id: c.id, status: { $in: ["open", "lapsed", "failed"] } }, { status: "failed", error: wrong, paymentId: f.paymentId, lookAt: null });
    await tellOwners(db);
    return db.charges.one({ id: c.id });
  }
  return db.transaction(async (tx) => {
    // Two at once: only one of them gets it.
    const mine = await tx.charges.take({ id: c.id, status: { $in: ["open", "lapsed", "failed"] } }, { status: "paid", paidAt: f.at ?? now(), how: f.how, paymentId: f.paymentId, error: null, lookAt: null });
    if (!mine) return tx.charges.one({ id: c.id });
    return give(tx, mine, mine.auto || mine.kind === "renewal" ? f.card : null);
  });
}
/** Moves the paid-until day on, and tells everyone it concerns. */
export async function give(tx: DB, c: Charge, card: Card | null) {
  const co = await tx.companies.one({ id: c.companyId });
  // Paid after the company was deleted. The owner sees it among the payments.
  if (!co) { await tellOwners(tx); return c; }
  const plan = await readPlan(tx), own = await tx.billing.one({ id: co.id }), span = nextPeriod(plan, own, today(), c.months);
  await tx.billing.put({ id: co.id }, { paidUntil: span.until, day: span.day, told: [], ...(card ? { card } : {}) });
  const saved = card ?? own?.card ?? null, done = (await tx.charges.take({ id: c.id }, { from: span.from, until: span.until }))!;
  await touch(tx, co.id, { by: null, who: APP_NAME, entity: "settings" });
  // The amount stays out of the log, which everyone in the company can read.
  await tx.activity.add({ companyId: co.id, at: now(), who: APP_NAME, whoSub: c.kind === "checkout" ? `Paid by ${c.by}` : c.kind === "renewal" ? "Monthly renewal" : "Support", title: `${APP_NAME} is paid until ${dMonthYear(span.until)}`, sub: "Billing", short: `${APP_NAME} paid`, before: own?.paidUntil ? dMonthYear(own.paidUntil) : null, after: dMonthYear(span.until), kind: c.kind === "renewal" ? "automatic" : "changed", area: "Settings", entity: "settings" });
  await tellPayers(tx, co, () => ({
    subject: `Receipt: ${APP_NAME} for ${co.name}`, heading: `Thank you, ${money(c.amount, c.currency)} received`,
    rows: [["Paid for", months(c.months)], ["From", dMonthYear(span.from)], ["Until", dMonthYear(span.until)], ["Paid with", done.how ?? "By hand"], ["Reference", c.reference]],
    text: saved ? `Your ${saved.name} is charged for the next month when this ends. You can stop that at any time on the Billing page.` : "This does not renew by itself. We write to you before it ends.", button: "Open billing",
  }));
  await tellOwners(tx);
  return done;
}

type Say = { subject: string; heading: string; text: string; button: string; rows?: [string, string][] };
/** Writes to everyone in a company who can pay. */
export async function tellPayers(tx: DB, co: Row<"companies">, say: () => Say) {
  const x = say(), url = `${appUrl()}/billing`;
  const mails: Mail[] = (await payers(tx, co.id)).map((u) => ({
    companyId: co.id, to: `${u.name} <${u.email}>`, subject: x.subject,
    ...letterOf({ company: co.name, heading: x.heading, parts: [{ text: `Hello ${firstWord(u.name)}. ${x.text}` }, ...(x.rows ? [{ title: "Details", rows: x.rows.map(([title, right]) => ({ title, right })) }] : []), { button: x.button, href: url }], foot: `You get this because you can pay for ${APP_NAME} at your company.` }),
  }));
  if (mails.length) await post(tx, mails);
}

const TRIES = 4, REST = 2;
async function failed(db: DB, c: Charge, why: string) {
  return db.transaction(async (tx) => {
    const mine = await tx.charges.take({ id: c.id, status: "open" }, { status: "failed", error: why, lookAt: null });
    if (!mine) return tx.charges.one({ id: c.id });
    const co = await tx.companies.one({ id: c.companyId }), s = await standingOf(tx, c.companyId);
    if (co) {
      await touch(tx, co.id, { by: null, who: APP_NAME, entity: "settings" });
      await tellPayers(tx, co, () => ({ subject: `We could not renew ${APP_NAME}`, heading: "Your card was not charged", text: `We tried to charge ${mine.how ?? "your card"} ${money(c.amount, c.currency)} for the next month of ${APP_NAME}. The answer was: ${why.replace(/[.\s]+$/, "")}. ${s.state === "locked" ? `${APP_NAME} is read-only until it is paid.` : s.lockOn ? `You can work as usual until ${dMonthYear(s.lockOn)}. After that ${APP_NAME} is read-only until it is paid.` : ""} You can pay now, with this card or another one.`, button: "Pay now" }));
    }
    await tellOwners(tx);
    return mine;
  });
}

/** Charges the saved card for the next month. The key makes sure one try happens once, on however many servers this runs. */
async function renew(db: DB, co: Row<"companies">, own: Row<"billing">, plan: PlanRow, until: string) {
  const card = own.card!, on = today(), before = await db.charges.find({ companyId: co.id, kind: "renewal", key: { $in: Array.from({ length: TRIES }, (_, n) => `${co.id}:${until}:${n}`) } }, { sort: { id: -1 } });
  if (before.length >= TRIES || before.some((x) => x.status !== "failed") || (before[0] && daysBetween(local(before[0].at).date, on) < REST)) return 0;
  const price = priceOf(plan, card.provider, on);
  let c: Charge;
  try {
    c = await db.charges.add({ companyId: co.id, company: co.name, reference: newReference(), key: `${co.id}:${until}:${before.length}`, provider: card.provider, kind: "renewal", live: card.live, amount: price.amount, currency: price.currency, at: now(), by: APP_NAME, email: card.email, how: card.name, customer: card.customer, lookAt: new Date(+now() + 5 * 60000) });
  } catch (e) { if ((e as { code?: number }).code === 11000) return 0; throw e; }
  await charge(db, c, card);
  return 1;
}
async function charge(db: DB, c: Charge, card: Card) {
  try { await act(db, c, await desks[card.provider].charge(c, card)); }
  // Nobody knows yet whether it went through. It stays open, and is looked up in a few minutes.
  catch (e) { if (!(e instanceof Away)) throw e; console.error(`Renewal ${c.reference} is not sure yet:`, e.message); }
}

const WAIT = [2, 5, 10, 30, 60, 180, 360], GIVE_UP = 3 * DAY;
/** Payments whose end was never heard, because someone closed the page or a message got lost. */
async function lookAgain(db: DB) {
  let n = 0;
  for (const seen of await db.charges.find({ status: "open", lookAt: { $lte: now() } }, { sort: { lookAt: 1 }, limit: 40 })) {
    const c = await db.charges.take({ id: seen.id, status: "open", lookAt: seen.lookAt }, { lookAt: new Date(+now() + (WAIT[seen.looks] ?? 720) * 60000) }, { looks: 1 }), p = c && providerOf(c);
    if (!c || !p) continue;
    n++;
    const old = +now() - +c.at > GIVE_UP;
    try {
      if (keyOf(p)?.live !== c.live) { if (old) await db.charges.set({ id: c.id, status: "open" }, { status: c.kind === "renewal" ? "failed" : "lapsed", error: "The key for it was changed", lookAt: null }); continue; }
      const found = await desks[p].look(c);
      if (c.kind === "renewal" && found.state === "missing" && !old) {
        // It never got there. The same reference makes it safe to send once more.
        const card = (await db.billing.one({ id: c.companyId }))?.card;
        if (card && card.name === c.how && card.customer === c.customer) await charge(db, c, card); else await failed(db, c, "The card was removed");
      } else if (found.state === "open" && old) await act(db, c, { state: "failed", why: "It was never finished" });
      else await act(db, c, found);
    } catch (e) { console.error(`Payment ${c.reference} could not be looked up:`, (e as Error).message); }
  }
  return n;
}

const EARLY = 3;
/** One email for each thing that is about to happen, and one when it does. */
async function remind(db: DB, co: Row<"companies">, own: Row<"billing"> | null, s: Standing, plan: PlanRow) {
  const on = today(), until = s.until!, left = daysBetween(on, until), renews = !!own?.card && keyOf(own.card.provider)?.live === own.card.live, was = own?.paidUntil === until ? "What you paid for" : "Your free time";
  const what = left > EARLY ? null : left >= 0 ? "soon" : s.state === "due" ? "ended" : "locked";
  if (!what || (renews && what === "ended") || own?.told.includes(`${until}:${what}`)) return 0;
  const p = priceOf(plan, own?.card?.provider ?? "paystack", on), price = `${money(p.amount, p.currency)} a month`, lock = dMonthYear(s.lockOn!), last = dMonthYear(until);
  const say: Say = what === "soon"
    ? renews ? { subject: `${APP_NAME} renews soon`, heading: `${APP_NAME} renews on ${last}`, text: `We charge ${own!.card!.name} ${money(p.amount, p.currency)} for the next month. There is nothing you need to do. You can stop the renewal or use another card on the Billing page.`, button: "Open billing" }
      : { subject: `${APP_NAME} for ${co.name} ends on ${last}`, heading: `${was} ends on ${last}`, text: `${APP_NAME} costs ${price} for your whole company. Pay before then and nothing changes for your team.`, button: "Pay now" }
    : what === "ended" ? { subject: `${APP_NAME} for ${co.name} needs a payment`, heading: `${was} ended on ${last}`, text: `Your team can work as usual until ${lock}. From then on ${APP_NAME} is read-only: everything stays there and can be opened, but nothing can be recorded until it is paid. It costs ${price}.`, button: "Pay now" }
    : { subject: `${APP_NAME} for ${co.name} is read-only`, heading: `${APP_NAME} is read-only for now`, text: `Nothing has been deleted, and everyone can still open and export your records. Recording starts again the moment you pay. It costs ${price}.`, button: "Pay now" };
  return db.transaction(async (tx) => {
    const b = await tx.billing.one({ id: co.id });
    if (b?.told.includes(`${until}:${what}`)) return 0;
    await tx.billing.put({ id: co.id }, { told: [...(b?.told ?? []), `${until}:${what}`].slice(-12) });
    await tellPayers(tx, co, () => say);
    // Open pages show the new state without being asked.
    await touch(tx, co.id, { by: null, who: APP_NAME, entity: "settings" });
    return 1;
  });
}

/** What billing does by itself, once a minute: look for lost payments, renew, and remind. */
export async function runBilling() {
  const db = await getDb();
  let n = await lookAgain(db);
  const plan = await readPlan(db), { date: on, time } = local(now());
  if (!plan.startedOn || time < "08:00") return n;
  const own = new Map((await db.billing.find({})).map((b) => [b.id, b]));
  for (const co of await db.companies.find({ pausedAt: null })) {
    const b = own.get(co.id) ?? null, s = standing(plan, b, on);
    if (!s.until) continue;
    try {
      if (b?.card && on >= s.until && keyOf(b.card.provider)?.live === b.card.live) n += await renew(db, co, b, plan, s.until);
      // Read again: a renewal that has just gone through leaves nothing to remind of.
      const { own: fresh, plan: _, ...then } = await standingOf(db, co.id);
      n += await remind(db, co, fresh, then, plan);
    } catch (e) { console.error(`Billing for company ${co.id} failed`, e); }
  }
  return n;
}

/** Money that went back, as the provider tells it. `total` is everything so far, `add` one refund with its own number. */
export async function refunded(db: DB, c: Charge, x: { total: number } | { add: number; id: string }) {
  await db.transaction(async (tx) => {
    const row = await tx.charges.one({ id: c.id });
    if (!row || (row.status !== "paid" && row.status !== "refunded")) return;
    if ("id" in x && !(await tx.charges.mark({ id: c.id }, "refunds", x.id))) return;
    const sum = "total" in x ? Math.max(row.refunded, x.total) : row.refunded + x.add;
    await tx.charges.set({ id: c.id }, { refunded: sum, status: sum >= row.amount ? "refunded" : "paid" });
    await tellOwners(tx);
  });
}
/** Forgets the card, so nothing is charged by itself any more. */
export async function forgetCard(s: Session) {
  const db = await getDb();
  const card = await db.transaction(async (tx) => {
    const own = await tx.billing.one({ id: s.company.id });
    if (!own?.card) throw new Refuse("There is no saved card");
    await tx.billing.set({ id: own.id }, { card: null });
    await touch(tx, own.id, { by: s.user.id, who: s.user.name, entity: "settings" });
    await tx.activity.add({ companyId: own.id, at: now(), who: s.user.name, whoSub: s.user.role, title: `Monthly renewal of ${APP_NAME} stopped`, sub: "Billing", short: "Renewal stopped", before: own.card.name, after: "No card", kind: "changed", area: "Settings", entity: "settings" });
    await tellOwners(tx);
    return own.card;
  });
  // Our copy is gone either way. This also asks the provider to forget it.
  if (keyOf(card.provider)?.live === card.live) await desks[card.provider].forget(card).catch((e) => console.error("The provider did not forget the card:", (e as Error).message));
}
