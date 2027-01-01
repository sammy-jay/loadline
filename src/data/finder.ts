import type { Currency } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { getDb, type Row } from "@/db";
import { reader } from "@/lib/once";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { addDays, addMonths, daysBetween, dm, dMonth, local, monthStart } from "@/lib/dates";
import { costUntil, dayOf, hireCost, lateCost, ratesNow, standbyRun } from "@/lib/hire";
import { checkBill, isBilled, openDays, rangeText, ticketAmount, tooMuch, type Finding } from "@/lib/bills";
import { money, num, plural } from "@/lib/format";
import { getContractors, getRentals, getStock, type ContractorRow, type RentalRow } from "./tables";

export const getBills = reader(async (companyId: number) => (await getDb()).invoices.find({ companyId }, { sort: { id: 1 } }));
export const getTickets = reader(async (companyId: number) => (await getDb()).tickets.find({ companyId }, { sort: { id: -1 } }));
export const getEquipment = reader(async (companyId: number) => (await getDb()).equipment.find({ companyId }, { sort: { id: 1 } }));
export const getBudgets = reader(async (companyId: number) => (await getDb()).budgets.find({ companyId }, { sort: { id: 1 } }));
export const getRequests = reader(async (companyId: number) => (await getDb()).requests.find({ companyId }, { sort: { id: -1 } }));

/** What is wrong with each bill that came in, by bill. */
export const getChecks = reader(async (companyId: number): Promise<Map<number, Finding[]>> => {
  const on = today(), [cons, rentals] = await Promise.all([getContractors(companyId, "in"), getRentals(companyId, "in")]), out = new Map<number, Finding[]>();
  for (const c of cons) for (const i of c.invoices) if (i.lines.length || i.number) {
    // What was already taken off is settled, so it is not pointed out again.
    if (i.dispute?.state === "settled") continue;
    const f = checkBill(i, rentals.filter((r) => r.contractorId === c.id), c.invoices.filter((o) => o.id < i.id), c.currency, on);
    if (f.length) out.set(i.id, f);
  }
  return out;
});

export type Tip = { key: string; kind: "late" | "standby" | "bill" | "days" | "ticket"; title: string; who: string; how: string; /** What it costs every day it goes on. */ perDay: number; /** So far, or in all. */ amount: number; currency: Currency; href: string; pop?: [string, number]; act: string; asked?: boolean };
/** What could be saved, or billed. Every figure comes with how it was worked out. */
export async function findings(s: Session): Promise<Tip[]> {
  const id = s.company.id, on = today(), out: Tip[] = [], see = can(s.user.role, "Rentals", "View");
  if (!see) return out;
  const rentals = await getRentals(id, s.side);
  if (s.side === "in") {
    for (const r of rentals) {
      if (r.returnedOn || r.cancelledAt || r.startOn > on || r.agreedOff) continue;
      const late = lateCost(r, on), run = standbyRun(r, on), now = dayOf(r, on).rate, base = { who: r.contractor, currency: r.currency, href: `/rentals?id=${r.id}`, pop: ["off-hire", r.id] as [string, number], asked: !!r.offHireAskedAt };
      if (late.days > 0) out.push({ ...base, key: `late:${r.id}`, kind: "late", title: `${r.name} is past its off-hire date`, how: `Planned until ${dMonth(r.endOn)}. ${plural(late.days, "day")} since then come to ${money(late.cost, r.currency)}.`, perDay: now, amount: late.cost, act: "End this hire" });
      else if (run >= s.company.standbyDays) { const from = addDays(on, 1 - run), c = hireCost(r, on, from, on); out.push({ ...base, key: `standby:${r.id}`, kind: "standby", title: `${r.name} has been on standby for ${plural(run, "day")}`, how: `On standby since ${dMonth(from)}. ${plural(c.days, "day")} at ${money(now, r.currency)} come to ${money(c.cost, r.currency)}.`, perDay: now, amount: c.cost, act: "End this hire" }); }
    }
    if (can(s.user.role, "Service charges", "View")) {
      const checks = await getChecks(id);
      for (const c of await getContractors(id, "in")) for (const i of c.invoices) {
        const f = checks.get(i.id), a = f ? tooMuch(f, i.balance) : 0;
        if (a > 0 && i.dispute?.state !== "open") out.push({ key: `bill:${i.id}`, kind: "bill", title: `Bill ${i.number ?? i.period} does not match your records`, who: c.name, how: f!.map((x) => x.text).join(". "), perDay: 0, amount: a, currency: c.currency, href: `/bills/${i.id}`, act: "Look at it" });
      }
    }
    return out.sort((a, b) => b.perDay - a.perDay || b.amount - a.amount);
  }
  const [bills, tickets, cons] = await Promise.all([getBills(id), getTickets(id), getContractors(id, "out")]), by = new Map(cons.map((c) => [c.id, c]));
  for (const r of rentals) {
    const open = openDays(r, bills, on);
    if (!open.length) continue;
    const days = open.reduce((n, d) => n + d.days, 0), cost = open.reduce((n, d) => n + d.cost, 0);
    if (cost > 0) out.push({ key: `days:${r.id}`, kind: "days", title: `${plural(days, "day")} of ${r.name} not billed`, who: r.contractor, how: `${open.map((d) => `${rangeText(d)}, ${plural(d.days, "day")}`).join("; ")}. At the agreed rates that is ${money(cost, r.currency)}.`, perDay: r.returnedOn ? 0 : dayOf(r, on).rate, amount: cost, currency: r.currency, href: `/rentals?id=${r.id}`, pop: ["bill", r.contractorId], act: "Make an invoice" });
  }
  for (const t of tickets) if (t.status === "signed" && !t.replacedBy && !isBilled(t.id, bills) && ticketAmount(t) > 0) out.push({ key: `ticket:${t.id}`, kind: "ticket", title: `Job ticket ${t.number} not billed`, who: by.get(t.contractorId)?.name ?? "", how: `Signed by ${t.signature?.name ?? "the client"} on ${dMonth(t.signature ? local(t.signature.at).date : t.on)}. ${num(t.hours, 1)} hours${t.extra ? " and a fixed amount" : ""}.`, perDay: 0, amount: ticketAmount(t), currency: t.currency, href: `/tickets?id=${t.id}`, pop: ["bill", t.contractorId], act: "Make an invoice" });
  return out.sort((a, b) => b.amount - a.amount);
}

export type Spend = { id: number; spent: number; pct: number; hires: number; bills: number };
/** What is charged to a budget: its hires up to today, and bills that are not for those hires. Nothing counts twice. */
export async function spending(companyId: number, rate: number): Promise<Map<number, Spend>> {
  const on = today(), [budgets, rentals, bills, cons] = await Promise.all([getBudgets(companyId), getRentals(companyId, "in"), getBills(companyId), getContractors(companyId, "in")]), cur = new Map(cons.map((c) => [c.id, c.currency]));
  const { convert } = await import("@/lib/format");
  return new Map(budgets.map((b) => {
    const hires = rentals.filter((r) => r.budgetId === b.id), own = bills.filter((i) => i.budgetId === b.id && i.status === "open");
    const a = hires.reduce((n, r) => n + convert(hireCost(r, on).cost, r.currency, b.currency, rate), 0);
    const other = own.reduce((n, i) => { const kept = i.lines.filter((l) => l.kind === "hire" && hires.some((h) => h.id === l.rentalId)).reduce((x, l) => x + l.amount, 0); return n + convert(Math.max(0, i.amount - kept), cur.get(i.contractorId) ?? b.currency, b.currency, rate); }, 0);
    return [b.id, { id: b.id, spent: a + other, pct: Math.round(((a + other) / b.amount) * 100), hires: hires.length, bills: own.length }];
  }));
}

/** How much of a contract is used, and how long it still runs. */
export function contractState(c: Pick<ContractorRow, "contractValue" | "certified" | "endsOn">, on: string) {
  const pct = c.contractValue > 0 ? Math.round((c.certified / c.contractValue) * 100) : null, left = c.endsOn ? daysBetween(on, c.endsOn) : null;
  return { pct, left, tone: (pct !== null && pct >= 100) || (left !== null && left < 0) ? ("red" as const) : (pct !== null && pct >= 80) || (left !== null && left <= 30) ? ("yellow" as const) : null, text: [pct !== null && pct >= 80 ? `${pct}% of the contract is used` : "", left !== null && left <= 30 ? (left < 0 ? `The contract ended on ${dm(c.endsOn!)}` : `The contract ends ${left === 0 ? "today" : `in ${plural(left, "day")}`}`) : ""].filter(Boolean).join(". ") };
}

export type Ahead = { month: string; cost: { currency: Currency; amount: number; sure: number }[]; hires: number };
/** What this month and the next will come to, if every hire ends when it is planned to. Hires already late are counted to the end of the month. */
export function ahead(rentals: RentalRow[], on: string): Ahead[] {
  return [0, 1].map((n) => {
    const from = addMonths(monthStart(on), n), to = addDays(addMonths(from, 1), -1), by = new Map<Currency, { amount: number; sure: number }>();
    let hires = 0;
    for (const r of rentals) {
      if (r.cancelledAt || r.startOn > to) continue;
      const last = r.returnedOn ?? (r.endOn < on ? to : r.endOn < to ? r.endOn : to);
      if (last < from) continue;
      const all = costUntil({ ...r, returnedOn: null }, last), before = r.startOn < from ? costUntil({ ...r, returnedOn: null, countLast: true }, addDays(from, -1)) : { cost: 0 }, sure = n === 0 ? hireCost(r, on, from, on).cost : 0;
      const x = by.get(r.currency) ?? { amount: 0, sure: 0 };
      by.set(r.currency, { amount: x.amount + Math.max(0, all.cost - before.cost), sure: x.sure + sure }); hires++;
    }
    return { month: from, hires, cost: [...by].map(([currency, v]) => ({ currency, ...v })) };
  });
}

export type Prices = { item: string; rows: { who: string; contractorId: number; rate: number; currency: Currency; on: string; code: string }[] };
/** What each contractor asked for the same kind of thing. Only from this company's own hires. */
export function prices(rentals: RentalRow[], on: string): Prices[] {
  const by = new Map<string, Map<number, Prices["rows"][number]>>();
  for (const r of [...rentals].sort((a, b) => a.startOn.localeCompare(b.startOn))) {
    if (r.cancelledAt) continue;
    const item = r.name.split(",").slice(0, 2).join(",").trim(), own = by.get(item.toLowerCase()) ?? new Map();
    own.set(r.contractorId, { who: r.contractor, contractorId: r.contractorId, rate: ratesNow(r, r.returnedOn ?? on).dayRate, currency: r.currency, on: r.startOn, code: r.code, item } as never);
    by.set(item.toLowerCase(), own);
  }
  return [...by.values()].filter((m) => m.size > 1).map((m) => ({ item: (m.values().next().value as never as { item: string }).item, rows: [...m.values()] }));
}
/** Hires that cost more so far than buying would have. */
export const buys = (rentals: RentalRow[], on: string) => rentals.filter((r) => r.buyPrice && !r.cancelledAt).map((r) => { const cost = hireCost(r, on).cost, day = dayOf(r, on).rate; return { id: r.id, name: r.name, code: r.code, who: r.contractor, currency: r.currency, price: r.buyPrice!, cost, pct: Math.round((cost / r.buyPrice!) * 100), daysLeft: cost >= r.buyPrice! || r.returnedOn || !day ? null : Math.ceil((r.buyPrice! - cost) / day), open: !r.returnedOn }; }).sort((a, b) => b.pct - a.pct);

/** When stock runs out at the pace of the last 30 days. Left out when there is too little to go by. */
export async function runsOut(companyId: number, on: string) {
  const db = await getDb(), since = addDays(on, -30), [stock, moves] = await Promise.all([getStock(companyId), db.movements.find({ companyId, quantity: { $lt: 0 }, at: { $gte: new Date(`${since}T00:00:00Z`) } })]);
  return stock.flatMap((x) => {
    const own = moves.filter((m) => m.stockId === x.id && !/^Counted/.test(m.movement)), used = own.reduce((n, m) => n - m.quantity, 0);
    if (own.length < 3 || x.onHand <= 0) return [];
    const days = Math.floor(x.onHand / (used / 30));
    return days <= 90 ? [{ id: x.id, name: x.name, siteId: x.siteId, onHand: x.onHand, unit: x.unit, perWeek: Math.round((used / 30) * 7 * 10) / 10, on: addDays(on, days), days, from: own.length }] : [];
  }).sort((a, b) => a.days - b.days);
}

export type Record_ = { rows: { label: string; value: string; bad: boolean }[]; from: string } | null;
/** How it has been to work with them, from our own records only. Nothing is said until there is enough to go by. */
export function trackRecord(c: ContractorRow, files: Row<"files">[], checks: Map<number, Finding[]>, on: string): Record_ {
  const bills = c.invoices, paid = bills.filter((i) => i.paidOn && i.balance <= 0);
  if (bills.length < 3) return null;
  const argued = bills.filter((i) => i.dispute).length;
  if (c.side === "out") {
    const late = paid.map((i) => Math.max(0, daysBetween(i.dueOn, i.paidOn!))), avg = late.length ? Math.round(late.reduce((n, x) => n + x, 0) / late.length) : 0, open = bills.filter((i) => i.balance > 0 && i.dueOn < on).length;
    return { rows: [{ label: "Pays on average", value: !paid.length ? "Nothing paid yet" : avg ? `${plural(avg, "day")} late` : "On time", bad: avg > 7 }, { label: "Late right now", value: open ? plural(open, "invoice") : "None", bad: open > 0 }, { label: "Disputed", value: argued ? `${argued} of ${bills.length}` : "None", bad: argued > 1 }], from: `From ${plural(bills.length, "invoice")}` };
  }
  const wrong = bills.filter((i) => checks.has(i.id) || i.dispute).length, old = files.filter((f) => f.contractorId === c.id && (f.missing || (f.expiresOn && f.expiresOn < on))).length, off = bills.reduce((n, i) => n + i.credit, 0);
  return { rows: [{ label: "Bills that did not match", value: wrong ? `${wrong} of ${bills.length}` : "None", bad: wrong > 0 }, { label: "Taken off after disputes", value: money(off, c.currency), bad: off > 0 }, { label: "Papers missing or expired", value: String(old), bad: old > 0 }], from: `From ${plural(bills.length, "bill")}` };
}

/** Days out and days idle for each item over a stretch, and what it brought in. */
export function useOf(e: Row<"equipment">, rentals: RentalRow[], from: string, to: string) {
  const start = e.boughtOn && e.boughtOn > from ? e.boughtOn : from, whole = Math.max(0, daysBetween(start, to) + 1), busy = new Set<string>();
  let income = 0;
  for (const r of rentals) if (r.equipmentId === e.id && !r.cancelledAt && r.startOn <= to) { const c = hireCost(r, to, start, to); income += c.cost; const a = r.startOn > start ? r.startOn : start; for (let n = 0; n < c.days; n++) busy.add(addDays(a, n)); }
  const earning = Math.min(whole, busy.size);
  return { whole, earning, idle: whole - earning, pct: whole ? Math.round((earning / whole) * 100) : 0, income };
}
