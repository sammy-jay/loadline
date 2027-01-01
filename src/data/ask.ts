import type { Currency, Side } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { stockState } from "@/lib/calc";
import { today } from "@/lib/clock";
import { addDays, dm, dMonthYear, monthStart, weekStart } from "@/lib/dates";
import { litres, money, num, plural, tonnes } from "@/lib/format";
import { hireCost, lateCost } from "@/lib/hire";
import { can, type Section } from "@/lib/roles";
import { hasPage, words, type PageKey } from "@/lib/sides";
import { decisions } from "./decisions";
import { findings, getBills, getEquipment, getTickets } from "./finder";
import { canSeeFile } from "./search";
import { getAgo, getAgoServices, getAgoUses, getBackloads, getContractors, getFiles, getRentals, getStock, paperNote, papersToChase } from "./tables";

/* The questions someone can ask. Each one is a fixed way of reading this company's own records, and every figure is worked out here.
 * The assistant only picks one of them and fills in the words and days. It never sees or writes a query. */
export type Row = { label: string; sub: string; value: string; href: string };
export type Reply = { total: string; rows: Row[]; from: string };
type Put = { words: string; from: string; to: string };
type Query = { ask: string; about: string; need: Section; side?: Side; page?: PageKey; /** What can be filled in. */ uses: ("words" | "days")[]; hold?: string; run(s: Session, p: Put, on: string): Promise<Reply> };

/** True when every word is somewhere in the text. "cranes" also finds a crane. */
const fits = (text: string, want: string) => { const t = text.toLowerCase(); return want.toLowerCase().split(/[\s,]+/).filter((w) => w.length > 1).every((w) => t.includes(w) || (w.length > 3 && t.includes(w.replace(/s$/, "")))); };
/** One total for each currency. They are never added together here. */
const sums = (x: { minor: number; currency: Currency }[]) => (["USD", "NGN"] as const).map((c) => [c, x.filter((y) => y.currency === c).reduce((n, y) => n + y.minor, 0)] as const).filter(([, n]) => n).map(([c, n]) => money(n, c)).join(" and ") || "Nothing";
const span = (p: Put) => `${dMonthYear(p.from)} to ${dMonthYear(p.to)}`;
const hires = async (s: Session, want: string) => (await getRentals(s.company.id, s.side)).filter((r) => !r.cancelledAt && fits(`${r.name} ${r.code} ${r.serial} ${r.contractor}`, want));
const now = (r: { returnedOn: string | null; startOn: string }, on: string) => r.startOn <= on && (!r.returnedOn || r.returnedOn > on);

export const QUERIES = {
  cost: { ask: "What did hires cost?", about: "Cost or income of hires by day, for some kind of item or contractor, between two days", need: "Rentals", uses: ["words", "days"], hold: "crane", async run(s, p, on) {
    const rows = (await hires(s, p.words)).flatMap((r) => { const c = hireCost(r, on, p.from, p.to); return c.days > 0 ? [{ r, c }] : []; }).sort((a, b) => b.c.cost - a.c.cost);
    return { total: sums(rows.map((x) => ({ minor: x.c.cost, currency: x.r.currency }))), rows: rows.map(({ r, c }) => ({ label: r.name, sub: `${r.code}, ${r.contractor}, ${plural(c.days, "day")}`, value: money(c.cost, r.currency), href: `/rentals?id=${r.id}` })), from: `From ${plural(rows.length, "hire")}, ${span(p)}, at the agreed rates` };
  } },
  open: { ask: "What is on hire now?", about: "Items on hire today", need: "Rentals", uses: ["words"], async run(s, p, on) {
    const rows = (await hires(s, p.words)).filter((r) => now(r, on));
    return { total: plural(rows.length, "hire"), rows: rows.map((r) => ({ label: r.name, sub: `${r.code}, ${r.contractor}, since ${dm(r.startOn)}`, value: `until ${dm(r.endOn)}`, href: `/rentals?id=${r.id}` })), from: "From your hires today" };
  } },
  late: { ask: "Which hires are past their off-hire date?", about: "Hires that should have ended, and what the extra days cost", need: "Rentals", uses: ["words"], async run(s, p, on) {
    const rows = (await hires(s, p.words)).filter((r) => now(r, on)).map((r) => ({ r, c: lateCost(r, on) })).filter((x) => x.c.days > 0).sort((a, b) => b.c.cost - a.c.cost);
    return { total: sums(rows.map((x) => ({ minor: x.c.cost, currency: x.r.currency }))), rows: rows.map(({ r, c }) => ({ label: r.name, sub: `${r.code}, ${r.contractor}, ${plural(c.days, "day")} late`, value: money(c.cost, r.currency), href: `/rentals?id=${r.id}` })), from: `From ${plural(rows.length, "hire")} past the planned day` };
  } },
  owed: { ask: "What is not paid yet?", about: "Bills or invoices that are still owed, late ones first", need: "Service charges", uses: ["words"], async run(s, p, on) {
    const rows = (await getContractors(s.company.id, s.side)).flatMap((c) => c.invoices.filter((i) => i.balance > 0 && fits(`${c.name} ${i.number ?? ""} ${i.period}`, p.words)).map((i) => ({ c, i }))).sort((a, b) => a.i.dueOn.localeCompare(b.i.dueOn));
    return { total: sums(rows.map((x) => ({ minor: x.i.balance, currency: x.c.currency }))), rows: rows.map(({ c, i }) => ({ label: c.name, sub: `${i.number ?? i.period}, ${i.dueOn < on ? "was due" : "due"} ${dm(i.dueOn)}`, value: money(i.balance, c.currency), href: `/bills/${i.id}` })), from: `From ${plural(rows.length, words(s.side).bill.toLowerCase())}` };
  } },
  billed: { ask: "What was billed?", about: "Bills or invoices by due date, between two days, paid or not", need: "Service charges", uses: ["words", "days"], async run(s, p) {
    const rows = (await getContractors(s.company.id, s.side)).flatMap((c) => c.invoices.filter((i) => i.dueOn >= p.from && i.dueOn <= p.to && fits(`${c.name} ${i.number ?? ""} ${i.period}`, p.words)).map((i) => ({ c, i })));
    return { total: sums(rows.map((x) => ({ minor: x.i.amount, currency: x.c.currency }))), rows: rows.map(({ c, i }) => ({ label: c.name, sub: `${i.number ?? i.period}, due ${dm(i.dueOn)}`, value: money(i.amount, c.currency), href: `/bills/${i.id}` })), from: `From ${plural(rows.length, words(s.side).bill.toLowerCase())} due ${span(p)}` };
  } },
  save: { ask: "Where could we save?", about: "Late hires, long standby and bills that do not match", need: "Rentals", side: "in", uses: ["words"], run: (s, p) => tips(s, p) },
  unbilled: { ask: "What have we not billed yet?", about: "Days on hire and signed job tickets that are on no invoice", need: "Rentals", side: "out", uses: ["words"], run: (s, p) => tips(s, p) },
  stock: { ask: "How much is in stock?", about: "Quantity of a material at each site", need: "Inventory", side: "in", page: "inventory", uses: ["words"], hold: "barite", async run(s, p) {
    const rows = (await getStock(s.company.id)).filter((x) => fits(`${x.name} ${x.serial} ${x.code}`, p.words)), site = new Map(s.sites.map((x) => [x.id, x.name]));
    return { total: plural(rows.length, "record"), rows: rows.map((x) => ({ label: x.name, sub: `${site.get(x.siteId) ?? ""}${stockState(x).key === "low" ? `, below the minimum of ${num(x.minimum)}` : ""}`, value: `${num(x.onHand, 2)} ${x.unit}`, href: `/inventory?id=${x.id}` })), from: "From your stock now" };
  } },
  ago: { ask: "How much AGO was used?", about: "Litres of diesel used by each service, between two days", need: "AGO tracker", side: "in", page: "ago", uses: ["words", "days"], hold: "generator", async run(s, p) {
    const id = s.company.id, [uses, services, sites] = await Promise.all([getAgoUses(id), getAgoServices(id), getAgo(id, s.company.agoMinimum)]), mine = uses.filter((u) => u.on >= p.from && u.on <= p.to);
    const rows = sites.flatMap((a) => services.filter((v) => fits(`${v.name} ${a.site.name}`, p.words)).map((v) => { const own = mine.filter((u) => u.siteId === a.site.id && u.serviceId === v.id); return { a, v, n: own.reduce((n, u) => n + u.litres, 0), days: own.length }; })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    return { total: litres(rows.reduce((n, x) => n + x.n, 0)), rows: rows.map((x) => ({ label: x.v.name, sub: `${x.a.site.name}, ${plural(x.days, "day")}`, value: litres(x.n), href: "/ago" })), from: `From the daily AGO sheet, ${span(p)}` };
  } },
  backload: { ask: "What was sent back?", about: "Weight sent from site to base by backload, including waste, between two days", need: "Backload", side: "in", page: "backload", uses: ["words", "days"], hold: "waste", async run(s, p) {
    const rows = (await getBackloads(s.company.id)).filter((b) => b.sailOn >= p.from && b.sailOn <= p.to && b.status !== "packing").map((b) => ({ b, own: b.lines.filter((l) => !l.missing && fits(`${l.contents} ${l.unitNo} ${l.owner} ${l.reason} ${b.vessel} ${b.number}`, p.words)) })).filter((x) => x.own.length), kg = (x: (typeof rows)[number]) => x.own.reduce((n, l) => n + l.kg, 0);
    return { total: tonnes(rows.reduce((n, x) => n + kg(x), 0)), rows: rows.map((x) => ({ label: x.b.number, sub: `${x.b.vessel}, ${dm(x.b.sailOn)}, ${plural(x.own.length, "unit")}`, value: tonnes(kg(x)), href: `/backload/${x.b.id}` })), from: `From ${plural(rows.length, "manifest")}, ${span(p)}` };
  } },
  gear: { ask: "Which equipment is free?", about: "Equipment that is not out on hire today", need: "Rentals", side: "out", page: "equipment", uses: ["words"], async run(s, p, on) {
    const [list, rentals] = await Promise.all([getEquipment(s.company.id), getRentals(s.company.id, "out")]), rows = list.filter((e) => !e.retiredAt && fits(`${e.name} ${e.code} ${e.serial} ${e.category}`, p.words) && !rentals.some((r) => r.equipmentId === e.id && !r.cancelledAt && now(r, on)));
    return { total: `${num(rows.length)} free`, rows: rows.map((e) => ({ label: e.name, sub: [e.code, e.place].filter(Boolean).join(", "), value: `${money(e.dayRate, e.currency)} a day`, href: `/equipment?id=${e.id}` })), from: "From your equipment list today" };
  } },
  tickets: { ask: "Which job tickets are not signed?", about: "Job tickets the client has not signed", need: "Job tickets", side: "out", page: "tickets", uses: ["words"], async run(s, p) {
    const [list, cons] = await Promise.all([getTickets(s.company.id), getContractors(s.company.id, "out")]), rows = list.filter((t) => t.status === "draft").map((t) => ({ t, who: cons.find((c) => c.id === t.contractorId)?.name ?? "" })).filter((x) => fits(`${x.t.number} ${x.t.work} ${x.who}`, p.words));
    return { total: plural(rows.length, "ticket"), rows: rows.map(({ t, who }) => ({ label: `Job ticket ${t.number}`, sub: `${who}, ${dm(t.on)}`, value: `${num(t.hours, 1)} hours`, href: `/tickets?id=${t.id}` })), from: "From your job tickets" };
  } },
  papers: { ask: "Which papers are missing or expire soon?", about: "Certificates and other files that are missing, expired or expire within 30 days", need: "Rentals", uses: ["words"], async run(s, p, on) {
    const rows = papersToChase((await getFiles(s.company.id)).filter((f) => canSeeFile(s.user.role, f) && fits(`${f.name} ${f.belongsLabel} ${f.belongsSub}`, p.words)), on);
    return { total: plural(rows.length, "paper"), rows: rows.map((x) => ({ label: x.name, sub: [x.file.belongsLabel, x.file.belongsSub].filter(Boolean).join(", "), value: paperNote(x), href: `/files/${x.file.id}` })), from: "From your files" };
  } },
  week: { ask: "What happened last week?", about: "The last full week, Monday to Sunday: what changed, what it cost and what to do", need: "Rentals", uses: [], run: (s) => lastWeek(s) },
} satisfies Record<string, Query>;
export type QueryKey = keyof typeof QUERIES;
const all = QUERIES as Record<QueryKey, Query>;

async function tips(s: Session, p: Put): Promise<Reply> {
  const rows = (await findings(s)).filter((t) => fits(`${t.title} ${t.who}`, p.words));
  return { total: sums(rows.map((t) => ({ minor: t.amount, currency: t.currency }))), rows: rows.map((t) => ({ label: t.title, sub: `${t.who}. ${t.how}`, value: money(t.amount, t.currency), href: t.href })), from: s.side === "in" ? "An estimate from your hires and bills" : "From your hires and signed job tickets" };
}
/** The last full week in figures, and what waits now. */
export async function lastWeek(s: Session): Promise<Reply> {
  const on = today(), to = addDays(weekStart(on), -1), from = addDays(to, -6), id = s.company.id, see = (x: Section) => can(s.user.role, x, "View"), rentals = (await getRentals(id, s.side)).filter((r) => !r.cancelledAt), rows: Row[] = [], put = (label: string, value: string, sub: string, href: string) => rows.push({ label, value, sub, href });
  const cost = (a: string, b: string) => sums(rentals.map((r) => ({ minor: hireCost(r, on, a, b).cost, currency: r.currency })));
  const began = rentals.filter((r) => r.startOn >= from && r.startOn <= to), ended = rentals.filter((r) => r.returnedOn && r.returnedOn >= from && r.returnedOn <= to), names = (x: typeof rentals) => x.slice(0, 3).map((r) => r.shortName).join(", ");
  put(s.side === "in" ? "Hires cost" : "Hires earned", cost(from, to), `The week before: ${cost(addDays(from, -7), addDays(from, -1))}`, "/rentals");
  if (began.length) put("Hires that started", num(began.length), names(began), "/rentals");
  if (ended.length) put("Hires that ended", num(ended.length), names(ended), "/rentals");
  if (see("Service charges")) { const bills = (await getBills(id)).filter((i) => i.status === "open" && i.dueOn >= from && i.dueOn <= to), cons = await getContractors(id, s.side), own = cons.flatMap((c) => c.invoices.filter((i) => bills.some((b) => b.id === i.id)).map((i) => ({ i, c }))), unpaid = own.filter((x) => x.i.balance > 0); if (own.length) put(`${words(s.side).bills} that were due`, sums(own.map((x) => ({ minor: x.i.amount, currency: x.c.currency }))), unpaid.length ? `${num(unpaid.length)} not paid in full` : "All paid", "/service-charges"); }
  if (s.side === "in" && see("AGO tracker") && hasPage(s.company, s.side, "ago")) for (const a of await getAgo(id, s.company.agoMinimum)) { const used = (x: string, y: string) => a.days.filter((d) => d.on >= x && d.on <= y).reduce((n, d) => n + d.used, 0), n = used(from, to); if (n) put(`AGO used at ${a.site.name}`, litres(n), `The week before: ${litres(used(addDays(from, -7), addDays(from, -1)))}`, "/ago"); }
  if (s.side === "in" && see("Backload") && hasPage(s.company, s.side, "backload")) { const b = (await getBackloads(id)).filter((x) => x.sailOn >= from && x.sailOn <= to && x.status !== "packing"), kg = b.reduce((n, x) => n + x.lines.reduce((m, l) => m + l.kg, 0), 0); if (kg) put("Sent back to base", tonnes(kg), plural(b.length, "manifest"), "/backload"); }
  for (const d of (await decisions(s)).slice(0, 5)) put(d.title, d.amount ?? d.pill, `To do. ${d.who}`, d.href ?? "/overview");
  return { total: "", rows, from: `${dMonthYear(from)} to ${dMonthYear(to)}, and what waits now` };
}

/** The questions this person may ask, on the side they are looking at. */
export const queriesOf = (s: Session) => (Object.keys(all) as QueryKey[]).filter((k) => { const q = all[k]; return can(s.user.role, q.need, "View") && (!q.side || q.side === s.side) && (!q.page || hasPage(s.company, s.side, q.page)); });
const isDay = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null);

/** What the Ask page shows. The question, the words and the days all come from the address, so an answer can be checked, changed and shared. */
export async function loadAsk(s: Session, q: Record<string, string | undefined>) {
  const on = today(), list = queriesOf(s), key = list.find((k) => k === q.q) ?? null, a = isDay(q.from) ?? monthStart(on), b = isDay(q.to) ?? on, [from, to] = a <= b ? [a, b] : [b, a], words = (q.words ?? "").trim().slice(0, 80);
  const uses = key ? all[key].uses : [], reply = key ? await all[key].run(s, { words: uses.includes("words") ? words : "", from, to }, on) : null;
  return { list: list.map((k) => ({ key: k as string, ask: all[k].ask })), picked: key as string | null, title: key ? all[key].ask : "", uses, hold: (key && all[key].hold) || "", words, from, to, reply: reply && { ...reply, rows: reply.rows.slice(0, 200), more: Math.max(0, reply.rows.length - 200) } };
}
