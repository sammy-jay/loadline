import { APP_NAME, APP_NAMES } from "@/lib/app";
import { getDb, type DB, type Row } from "@/db";
import type { TableName } from "@/db/schema";
import { connected, setupOf } from "@/billing/keys";
import { readPlan } from "@/billing/state";
import { now, today } from "@/lib/clock";
import { LETTER } from "@/lib/contact";
import { addDays, dMonth, local, moment } from "@/lib/dates";
import { plural } from "@/lib/format";
import { watched } from "@/lib/health";
import { appUrl, mailbox } from "@/lib/mail";
import { standing, type Standing } from "@/lib/plan";
import type { Owner } from "./auth";

/*
 * What the owner's pages show. On purpose this counts records and never reads them: how much a company uses the app is
 * the owner's business, what it owes or burns is not.
 */
const DAY = 86400000, NEW = 14, QUIET = 14, SPAN = 30;
export type State = "active" | "new" | "quiet" | "invited" | "paused";
export type Client = {
  id: number; name: string; field: string; createdAt: Date; state: State; people: number; admins: number; online: number; lastAt: Date | null;
  /** Changes made by its people in the last 30 days. */
  changes: number; pausedWhy: string | null;
  /** Whether it paid for the app, and until when. */
  pay: Standing & { renews: boolean };
};
type Person = Pick<Row<"users">, "id" | "companyId" | "name" | "email" | "role" | "status" | "lastActiveAt" | "removedAt">;

const people = (db: DB): Promise<Person[]> => db.users.find({}, { sort: { id: 1 }, without: ["passwordHash", "readAlerts", "emails"] });
/** On the internet, and not on somebody's own computer. */
const isOnline = () => appUrl().startsWith("https://");
/** Who has a tab open right now. */
async function onlineNow(db: DB) { return new Set((await db.presence.find({ at: { $gt: new Date(Date.now() - 50000) } })).map((p) => p.userId)); }
/** Counts made by the database, so nothing has to be read to be counted. */
const countBy = async (db: DB, table: TableName, match: object, by: unknown) => (await db.raw.collection(table).aggregate<{ _id: string | number; n: number; own: number[] }>([{ $match: match }, { $group: { _id: by, n: { $sum: 1 }, own: { $addToSet: "$companyId" } } }]).toArray());
/** What people did themselves. Lines the app or an owner wrote do not count as use. */
const byPeople = (since: Date) => ({ at: { $gte: since }, who: { $nin: [...APP_NAMES, "Unknown"] } });

async function clients(db: DB, all?: Person[], on?: Set<number>): Promise<Client[]> {
  const since = new Date(+now() - SPAN * DAY);
  const [plan, bills, list, users, online, done] = await Promise.all([readPlan(db), db.billing.find({}), db.companies.find({}, { sort: { id: -1 } }), all ?? people(db), on ?? onlineNow(db), countBy(db, "activity", byPeople(since), "$companyId")]);
  const made = new Map(done.map((x) => [x._id, x.n])), bill = new Map(bills.map((b) => [b.id, b])), day = today();
  return list.map((c) => {
    const own = users.filter((u) => u.companyId === c.id && u.status !== "removed"), active = own.filter((u) => u.status === "active");
    const lastAt = own.reduce<Date | null>((t, u) => (u.lastActiveAt && (!t || u.lastActiveAt > t) ? u.lastActiveAt : t), null), idle = +now() - +(lastAt ?? c.createdAt);
    const state: State = c.pausedAt ? "paused" : !active.length ? "invited" : idle > QUIET * DAY ? "quiet" : +now() - +c.createdAt < NEW * DAY ? "new" : "active";
    return { id: c.id, name: c.name, field: c.field, createdAt: c.createdAt, state, people: own.length, admins: active.filter((u) => u.role === "Super admin").length, online: active.filter((u) => online.has(u.id)).length, lastAt, changes: made.get(c.id) ?? 0, pausedWhy: c.pausedWhy, pay: { ...standing(plan, bill.get(c.id) ?? null, day), renews: !!bill.get(c.id)?.card } };
  });
}
const letters = async (db: DB) => (await db.messages.find({ companyId: null }, { sort: { at: -1 }, limit: 500, without: ["html", "attachments"] })).filter((m) => m.subject.startsWith(LETTER) && m.replyTo);
/** Emails that are really emails. Messages from the contact page have their own page. */
const mails = async (db: DB, limit: number) => (await db.messages.find({}, { sort: { at: -1 }, limit, without: ["html", "attachments", "body"] })).filter((m) => !(m.companyId === null && m.subject.startsWith(LETTER)));

type Need = { key: string; tone: "red" | "yellow" | "blue"; icon: "alert" | "card" | "mail" | "message" | "building" | "team" | "timer"; title: string; sub: string; href: string; go: string };
type View = (o: Owner, q: Record<string, string>) => Promise<unknown>;
const view = <F extends View>(f: F) => f;

export const views = {
  shell: view(async (o) => {
    const db = await getDb(), [list, open, on] = await Promise.all([db.companies.find({}, { sort: { name: 1 } }), letters(db), onlineNow(db)]);
    return { me: { id: o.id, name: o.name, email: o.email }, today: today(), companies: list.map((c) => ({ id: c.id, name: c.name, paused: !!c.pausedAt })), letters: open.filter((m) => !m.doneAt).length, online: on.size, mailbox: !!mailbox() };
  }),
  overview: view(async () => {
    const db = await getDb(), on = today(), first = addDays(on, 1 - SPAN), week = new Date(+now() - 7 * DAY);
    const [users, online] = await Promise.all([people(db), onlineNow(db)]);
    const [broken, closing, plan, odd, list, days, open, failed, beat, log, watch] = await Promise.all([
      db.faults.find({ at: { $gt: week } }, { limit: 50 }), db.companies.find({ closeAskedAt: { $type: "date" } } as never),
      readPlan(db), Promise.all([db.charges.find({ disputed: true, at: { $gt: new Date(+now() - 90 * DAY) } }, { sort: { id: -1 }, limit: 10 }), db.charges.find({ kind: "checkout", status: "failed", at: { $gt: new Date(+now() - 14 * DAY) } }, { sort: { id: -1 }, limit: 10 })]).then((x) => x.flat()),
      clients(db, users, online),
      countBy(db, "activity", byPeople(moment(first)), { $dateToString: { date: "$at", format: "%Y-%m-%d", timezone: "+01:00" } }),
      letters(db), db.messages.count({ status: "failed", at: { $gt: week } }), db.jobs.one({ id: "beat" }), db.ownerLog.find({}, { sort: { at: -1, id: -1 }, limit: 6 }), db.jobs.one({ id: "watch" }),
    ]);
    const waiting = open.filter((m) => !m.doneAt), use = new Map(days.map((d) => [d._id, d])), needs: Need[] = [];
    if (waiting.length) needs.push({ key: "letters", tone: "blue", icon: "message", title: waiting.length === 1 ? `${waiting[0].subject.slice(LETTER.length)} wrote to you` : `${waiting.length} messages wait for an answer`, sub: "From the contact page", href: "/owner/messages", go: "Read" });
    if (!mailbox()) needs.push({ key: "mailbox", tone: "yellow", icon: "mail", title: "No mailbox is connected", sub: "Alerts, invites and password links are not sent", href: "/owner/emails", go: "See how" });
    if (failed) needs.push({ key: "failed", tone: "red", icon: "mail", title: `${plural(failed, "email")} did not arrive`, sub: "In the last seven days", href: "/owner/emails?tab=failed", go: "Look" });
    // The clock moves on every minute while the server runs.
    if (!beat || Date.now() - +beat.until > 5 * 60000) needs.push({ key: "beat", tone: "red", icon: "timer", title: "Background work has stopped", sub: beat && +beat.until ? `Last run ${dMonth(local(beat.until).date)}, ${local(beat.until).time}. Alerts and reports wait for it.` : "Alerts and reports wait for it", href: "/owner/settings", go: "Open" });
    if (isOnline() && !watched(watch)) needs.push({ key: "watch", tone: "yellow", icon: "alert", title: "Nothing outside watches the site", sub: "If it goes down, nobody tells you", href: "/owner/settings", go: "See how" });
    if (plan.startedOn && !connected().length) needs.push({ key: "pay", tone: "red", icon: "card", title: "Companies cannot pay online", sub: "No payment provider is connected, but charging has started", href: "/owner/billing", go: "See how" });
    if (plan.startedOn && connected().some((p) => !setupOf(p).live)) needs.push({ key: "test", tone: "red", icon: "card", title: "A test key is in use while you charge", sub: "Anyone can pay with a test card, and no money arrives", href: "/owner/billing", go: "Look" });
    if (broken.length) needs.push({ key: "faults", tone: "yellow", icon: "alert", title: broken.length === 1 ? "Something in the app broke" : `${broken.length} things in the app broke`, sub: `In the last seven days, ${plural(broken.reduce((n, x) => n + x.n, 0), "time")} in all`, href: "/owner/settings", go: "Look" });
    for (const x of closing) needs.push({ key: `close:${x.id}`, tone: "red", icon: "building", title: `${x.name} asks to close its account`, sub: `Asked on ${dMonth(local(x.closeAskedAt!).date)}`, href: `/owner/companies/${x.id}`, go: "Open" });
    for (const x of odd) needs.push({ key: `charge:${x.id}`, tone: "red", icon: "card", title: x.disputed ? `${x.company} disputes a payment` : `A payment from ${x.company} was not counted`, sub: x.disputed ? "Answer it at the provider" : x.error ?? "It does not add up", href: "/owner/billing?tab=payments", go: "Look" });
    for (const c of list) {
      if (c.state !== "paused" && (c.pay.state === "locked" || c.pay.state === "due")) needs.push({ key: `due:${c.id}`, tone: c.pay.state === "locked" ? "red" : "yellow", icon: "card", title: `${c.name} has not paid`, sub: c.pay.state === "locked" ? `Read-only since ${dMonth(c.pay.lockOn!)}` : `Read-only from ${dMonth(c.pay.lockOn!)}`, href: `/owner/companies/${c.id}`, go: "Open" });
      if (c.state === "paused") continue;
      const age = Math.floor((+now() - +c.createdAt) / DAY), at = { href: `/owner/companies/${c.id}`, go: "Open" };
      if (c.state !== "invited" && !c.admins) needs.push({ key: `admin:${c.id}`, tone: "red", icon: "team", title: `${c.name} has no super admin`, sub: "Nobody there can invite people or change settings", ...at });
      else if (c.state === "invited" && age >= 3) needs.push({ key: `invited:${c.id}`, tone: "yellow", icon: "building", title: `${c.name} has not joined yet`, sub: `Invited ${plural(age, "day")} ago`, ...at });
      else if (c.state === "quiet") needs.push({ key: `quiet:${c.id}`, tone: "yellow", icon: "building", title: `${c.name} has gone quiet`, sub: c.lastAt ? `Last seen ${dMonth(local(c.lastAt).date)}` : "Nobody has signed in yet", ...at });
      else if (age >= 3 && age < SPAN && c.changes <= 1) needs.push({ key: `start:${c.id}`, tone: "blue", icon: "building", title: `${c.name} may need a hand`, sub: `Set up ${plural(age, "day")} ago and hardly anything is recorded`, ...at });
    }
    const rank = { red: 0, yellow: 1, blue: 2 };
    return {
      figures: { companies: list.length, paused: list.filter((c) => c.state === "paused").length, fresh: list.filter((c) => +now() - +c.createdAt < SPAN * DAY).length, people: users.filter((u) => u.status === "active").length, week: users.filter((u) => u.status === "active" && u.lastActiveAt && u.lastActiveAt > week).length, online: online.size, onlineAt: list.filter((c) => c.online).length },
      needs: needs.sort((a, b) => rank[a.tone] - rank[b.tone]),
      days: Array.from({ length: SPAN }, (_, n) => { const d = addDays(first, n), x = use.get(d); return { on: d, n: x?.n ?? 0, companies: x?.own.length ?? 0 }; }),
      newest: list.slice(0, 5), log,
    };
  }),
  billing: view(async () => {
    const db = await getDb(), month = moment(today().slice(0, 8) + "01"), [plan, list, rows, sums] = await Promise.all([readPlan(db), clients(db), db.charges.find({ status: { $in: ["paid", "refunded", "failed"] } }, { sort: { id: -1 }, limit: 300 }),
      // Test payments are not income.
      db.raw.collection("charges").aggregate<{ _id: string; got: number }>([{ $match: { live: true, status: { $in: ["paid", "refunded"] }, paidAt: { $gte: month } } }, { $group: { _id: "$currency", got: { $sum: { $subtract: ["$amount", "$refunded"] } } } }]).toArray()]);
    const got = (c: string) => sums.find((x) => x._id === c)?.got ?? 0;
    return {
      plan: { ngn: plan.ngn, usd: plan.usd, trialDays: plan.trialDays, graceDays: plan.graceDays, startedOn: plan.startedOn }, month: { ngn: got("NGN"), usd: got("USD") },
      setups: [{ ...setupOf("paystack"), hook: `${appUrl()}/api/hooks/paystack` }, { ...setupOf("stripe"), hook: `${appUrl()}/api/hooks/stripe` }], mailbox: !!mailbox(),
      rows: list.map(({ id, name, people, state, pay }) => ({ id, name, people, paused: state === "paused", pay })), payments: rows.map(payment),
    };
  }),
  companies: view(async () => ({ rows: await clients(await getDb()) })),
  company: view(async (_, q) => {
    const db = await getDb(), id = Number(q.id), c = Number.isInteger(id) && id > 0 ? (await clients(db)).find((x) => x.id === id) : undefined;
    if (!c) return null;
    const tables = [["Hires", "rentals"], ["Shared hires", "shares"], ["Equipment", "equipment"], ["Job tickets", "tickets"], ["Quotes", "quotes"], ["Materials", "stock"], ["Days of AGO", "agoDays"], ["Backloads", "backloads"], ["Contractors and clients", "contractors"], ["Invoices", "invoices"], ["Files", "files"], ["Imports", "imports"]] as const;
    const [own, paid, plan, bill, users, on, sites, note, log, sizes, week, ...counts] = await Promise.all([
      db.companies.one({ id }),
      db.charges.find({ companyId: id, status: { $in: ["paid", "refunded", "failed"] } }, { sort: { id: -1 }, limit: 6 }), readPlan(db), db.billing.one({ id }),
      db.users.find({ companyId: id }, { sort: { id: 1 }, without: ["passwordHash", "readAlerts", "emails"] }), onlineNow(db), db.sites.find({ companyId: id }, { sort: { id: 1 } }), db.clientNotes.one({ id }), db.ownerLog.find({ companyId: id }, { sort: { at: -1, id: -1 }, limit: 12 }),
      db.raw.collection("uploads.files").aggregate<{ n: number }>([{ $match: { filename: { $regex: `^${id}/` } } }, { $group: { _id: null, n: { $sum: "$length" } } }]).toArray(),
      db.activity.count({ companyId: id, ...byPeople(new Date(+now() - 7 * DAY)) }), ...tables.map(([, t]) => db[t as "rentals"].count((t === "shares" ? { status: "open", $or: [{ inId: id }, { outId: id }] } : { companyId: id }) as never)),
    ]);
    return { c, kind: own?.kind ?? "operator", closing: own?.closeAskedAt ?? null, bill: { card: bill?.card?.name ?? null, price: { ngn: plan.ngn, usd: plan.usd }, trialDays: plan.trialDays, payments: paid.map(payment) }, week, people: users.map((u) => pick(u, on)), sites: sites.map((s) => ({ id: s.id, name: s.name, kind: s.kind })), note: { text: note?.note ?? "", by: note?.note ? note.by : null, at: note?.note ? note.at : null }, log, ai: own?.aiOn ? (await db.aiUses.find({ companyId: id, month: local(now()).date.slice(0, 7) })).reduce((n, x) => n + x.cost, 0) : null, bytes: sizes[0]?.n ?? 0, use: tables.map(([label], n) => ({ label, n: counts[n] })) };
  }),
  people: view(async () => {
    const db = await getDb(), [users, on, list] = await Promise.all([people(db), onlineNow(db), db.companies.find({})]), of = new Map(list.map((c) => [c.id, c]));
    return { rows: users.map((u) => ({ ...pick(u, on), companyId: u.companyId, company: of.get(u.companyId)?.name ?? "", paused: !!of.get(u.companyId)?.pausedAt })).sort((a, b) => Number(b.online) - Number(a.online) || +(b.lastActiveAt ?? 0) - +(a.lastActiveAt ?? 0)) };
  }),
  messages: view(async () => ({
    rows: (await letters(await getDb())).map((m) => {
      // The letter ends with the name, the company and the address of who wrote it.
      const parts = m.body.split("\n\n"), name = m.subject.slice(LETTER.length), sign = parts.pop() ?? "", line = sign.split("\n")[0];
      return { id: m.id, name, email: m.replyTo!, company: line.startsWith(`${name}, `) ? line.slice(name.length + 2) : "", text: parts.join("\n\n"), at: m.at, done: !!m.doneAt };
    }),
  })),
  notices: view(async () => {
    const db = await getDb(), [rows, list] = await Promise.all([db.notices.find({}, { sort: { id: -1 }, limit: 100 }), db.companies.find({})]), of = new Map(list.map((c) => [c.id, c.name])), clock = new Date();
    return { rows: rows.map((n) => ({ ...n, to: n.companyId ? of.get(n.companyId) ?? "" : "Every company", live: !n.endedAt && (!n.until || n.until > clock) })) };
  }),
  emails: view(async () => {
    const db = await getDb(), [rows, list] = await Promise.all([mails(db, 300), db.companies.find({})]), of = new Map(list.map((c) => [c.id, c.name])), box = mailbox();
    return {
      box: box && { from: box.from, host: box.host },
      // Never the text: it can hold someone's password link or a client's figures.
      rows: rows.map((m) => ({ id: m.id, to: m.to, subject: m.companyId ? kindOf(m.subject) : m.subject, status: m.status, at: m.at, error: m.error, company: m.companyId ? of.get(m.companyId) ?? "" : "", again: m.status === "failed" && !m.lostFiles })),
    };
  }),
  log: view(async () => ({ rows: await (await getDb()).ownerLog.find({}, { sort: { at: -1, id: -1 }, limit: 300 }) })),
  settings: view(async (o) => {
    const db = await getDb(), [broken, owners, asked, stats, beat, devices, watch, mine] = await Promise.all([db.faults.find({}, { sort: { at: -1 }, limit: 20 }), db.owners.find({}, { sort: { id: 1 }, without: ["passwordHash"] }), db.ownerLinks.find({ ownerId: null, usedAt: null, expiresAt: { $gt: new Date() } }), db.raw.stats().catch(() => null), db.jobs.one({ id: "beat" }), db.ownerSessions.count({ ownerId: o.id, expiresAt: { $gt: new Date() } }), db.jobs.one({ id: "watch" }), db.owners.one({ id: o.id })]);
    const box = mailbox();
    return {
      broken: broken.map(({ id, at, where, what, n }) => ({ id, at, where, what, n })),
      owners: owners.map(({ id, name, email, lastActiveAt, second }) => ({ id, name, email, lastActiveAt, step: !!second?.on })), asked: asked.filter((x) => x.email).map((x) => ({ name: x.name, email: x.email })), devices, spare: mine?.second?.on ? mine.second.spare.length : null,
      system: { scrambled: !!process.env.SECRET_KEY?.trim(), online: isOnline(), watched: watched(watch), watchAt: watch && +watch.until ? watch.until : null, bytes: stats ? Number(stats.dataSize ?? 0) + Number(stats.indexSize ?? 0) : null, where: process.env.MONGODB_URI?.trim() ? "In the cloud" : "On this computer", beat: beat && +beat.until ? new Date(+beat.until - 50000) : null, mail: box ? box.from : null, url: process.env.APP_URL || "http://localhost:3000" },
    };
  }),
};
/** A payment to the app. Never the provider's codes. */
const payment = (c: Row<"charges">) => ({ id: c.id, companyId: c.companyId, company: c.company, at: c.paidAt ?? c.at, amount: c.amount, currency: c.currency, months: c.months, how: c.how, provider: c.provider, kind: c.kind, live: c.live, status: c.status, refunded: c.refunded, disputed: c.disputed, error: c.error, note: c.note, by: c.by, reference: c.reference, from: c.from, until: c.until });
const pick = (u: Person, on: Set<number>) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, lastActiveAt: u.lastActiveAt, online: u.status === "active" && on.has(u.id) });
/** A client's own subjects can hold names and amounts, so only the kind of email is shown. */
function kindOf(subject: string) {
  const s = APP_NAMES.reduce((x, name) => x.replaceAll(name.toLowerCase(), "@app"), subject.toLowerCase());
  if (s.includes("password")) return "Password link";
  if (/invited you|your @app account/.test(s)) return "Invitation";
  if (s.startsWith("receipt: @app")) return `Receipt for ${APP_NAME}`;
  if (/^(@app renews|@app for .* (ends on|needs a payment|is read-only)|we could not renew @app|the price of @app|@app will cost)/.test(s)) return `About paying for ${APP_NAME}`;
  if (/waiting,/.test(s) || /^(mon|tues|wednes|thurs|fri|satur|sun)day:/.test(s)) return "Morning summary";
  if (s.startsWith("a notice about")) return "Notice";
  if (/things to look at/.test(s)) return "Alerts";
  return "Alert, report or letter";
}

export type Views = typeof views;
export type ViewName = keyof Views;
export type ViewOf<K extends ViewName> = NonNullable<Awaited<ReturnType<Views[K]>>>;
/** `at` says which of two answers is the newer one. */
export type Seen<K extends ViewName> = { at: number; data: ViewOf<K> };
export async function readOwnerView<K extends ViewName>(o: Owner, name: K, q: Record<string, string> = {}): Promise<Seen<K> | null> {
  const at = Date.now(), data = await (views[name] as View)(o, q);
  return data ? { at, data: data as ViewOf<K> } : null;
}
