import type { Session } from "@/lib/auth";
import { getDb } from "@/db";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { addDays, local } from "@/lib/dates";
import { quoteTotal } from "@/lib/quotes";
import { isBilled, openDays, rangeText, ticketAmount, tooMuch, type Finding } from "@/lib/bills";
import { hireCost, type Terms } from "@/lib/hire";
import { buys, findings, getBills, getBudgets, getChecks, getEquipment, getRequests, getTickets, prices, spending, useOf } from "./finder";
import { getContractors, getFiles, getRentals, getStock } from "./tables";
import { canSeeFile } from "./search";

/* The pages that came with the two sides. Each one reads only this company's records. */
export async function loadSavings(s: Session) {
  const on = today(), [tips, rentals, done] = await Promise.all([findings(s), getRentals(s.company.id, s.side), (await getDb()).results.find({ companyId: s.company.id, side: s.side === "in" ? { $ne: "out" } : "out" }, { sort: { on: -1, id: -1 }, limit: 500 })]);
  const money = can(s.user.role, "Service charges", "View");
  return { tips, done: done.map(({ id, title, amount, currency, on, who, kind, rentalId, invoiceId }) => ({ id, title, amount, currency, on, who, kind, href: invoiceId ? `/bills/${invoiceId}` : rentalId ? `/rentals?id=${rentalId}` : null })), prices: s.side === "in" && money ? prices(rentals, on) : [], buys: s.side === "in" && money ? buys(rentals, on) : [] };
}
export async function loadEquipment(s: Session) {
  const on = today(), id = s.company.id, [list, rentals, files] = await Promise.all([getEquipment(id), getRentals(id, "out"), getFiles(id)]), from = addDays(on, -89), money = can(s.user.role, "Service charges", "View");
  return { rows: list.map((e) => {
    const own = rentals.filter((r) => r.equipmentId === e.id && !r.cancelledAt), out = own.find((r) => !r.returnedOn && r.startOn <= on), next = own.filter((r) => r.startOn > on).sort((a, b) => a.startOn.localeCompare(b.startOn))[0], use = useOf(e, rentals, from, on);
    const hire = (r: typeof out) => (r ? { id: r.id, code: r.code, who: r.contractor, startOn: r.startOn, endOn: r.endOn } : null);
    return { ...e, retiredAt: e.retiredAt?.toISOString() ?? null, out: hire(out), next: hire(next), use: { ...use, income: money ? use.income : 0 }, past: own.map((r) => ({ id: r.id, code: r.code, who: r.contractor, startOn: r.startOn, endOn: r.returnedOn ?? r.endOn })).sort((a, b) => b.startOn.localeCompare(a.startOn)).slice(0, 8), files: files.filter((f) => f.entity === "equipment" && f.entityId === e.id).map((f) => ({ id: f.id, name: f.name })) };
  }) };
}
export async function loadTickets(s: Session) {
  const id = s.company.id, [list, bills, cons, rentals, files] = await Promise.all([getTickets(id), getBills(id), getContractors(id, "out"), getRentals(id, "out"), getFiles(id)]);
  return { rows: list.map((t) => ({ ...t, at: t.at.toISOString(), signature: t.signature && { ...t.signature, at: t.signature.at.toISOString() }, amount: ticketAmount(t), client: cons.find((c) => c.id === t.contractorId)?.name ?? "", hire: rentals.find((r) => r.id === t.rentalId)?.code ?? null, billed: isBilled(t.id, bills), files: files.filter((f) => f.entity === "ticket" && f.entityId === t.id).map((f) => ({ id: f.id, name: f.name })) })) };
}
export async function loadQuotes(s: Session) {
  const id = s.company.id, [list, cons, rentals] = await Promise.all([(await getDb()).quotes.find({ companyId: id }, { sort: { id: -1 } }), getContractors(id, "out"), getRentals(id, "out")]);
  return { rows: list.map(({ key: _, ...q }) => { const c = cons.find((c) => c.id === q.contractorId); return { ...q, sentAt: q.sentAt?.toISOString() ?? null, decidedAt: q.decidedAt?.toISOString() ?? null, client: c?.name ?? "", email: c?.contactEmail ?? "", total: quoteTotal(q).total, hires: rentals.filter((r) => r.quoteId === q.id).map((r) => ({ id: r.id, code: r.code })) }; }) };
}
export async function loadBill(s: Session, x?: string) {
  const db = await getDb(), id = s.company.id, inv = /^\d{1,12}$/.test(x ?? "") ? await db.invoices.one({ id: Number(x), companyId: id }) : null, con = inv && (await db.contractors.one({ id: inv.contractorId, companyId: id }));
  if (!inv || !con) return null;
  const [pays, talks, files, checks, rentals, hist] = await Promise.all([db.payments.find({ companyId: id, invoiceId: inv.id }, { sort: { paidOn: 1, id: 1 } }), db.talks.find({ companyId: id, invoiceId: inv.id }, { sort: { id: 1 } }), getFiles(id), con.side === "in" ? getChecks(id) : new Map<number, Finding[]>(), getRentals(id, con.side), db.activity.find({ companyId: id, entity: "contractor", entityId: con.id }, { sort: { id: -1 }, limit: 200 })]);
  const paid = pays.reduce((n, p) => n + p.amount, 0), found = inv.status === "open" ? checks.get(inv.id) ?? [] : [], on = today(), name = inv.number ?? inv.period;
  return {
    b: { id: inv.id, status: inv.status, number: inv.number, period: inv.period, amount: inv.amount, credit: inv.credit, dueOn: inv.dueOn, sentOn: inv.sentOn, promisedOn: inv.promisedOn, remindedOn: inv.remindedOn, note: inv.note, taxes: inv.taxes, paid, balance: inv.amount - paid, both: !!inv.twin, dispute: inv.dispute && { ...inv.dispute, at: inv.dispute.at.toISOString(), settledAt: inv.dispute.settledAt?.toISOString() ?? null } },
    c: { id: con.id, name: con.name, side: con.side, currency: con.currency, contactName: con.contactName, contactEmail: con.contactEmail },
    lines: inv.lines.map((l) => { const r = rentals.find((r) => r.id === l.rentalId), a = r && l.from && l.to ? hireCost(r, on, l.from, l.to) : null; return { ...l, code: r?.code ?? null, agreed: a && { days: a.days, amount: a.cost, standby: a.standby } }; }),
    found, wrong: tooMuch(found, inv.amount), pays: pays.map(({ id, amount, paidOn, reference }) => ({ id, amount, paidOn, reference })), talks: talks.map(({ id, at, who, company, text, mine }) => ({ id, at: at.toISOString(), who, company, text, mine })),
    files: files.filter((f) => canSeeFile(s.user.role, f) && ((f.entity === "invoice" && f.entityId === inv.id) || (f.entity === "rental" && inv.lines.some((l) => l.rentalId === f.entityId)))).map((f) => ({ id: f.id, name: f.name, type: f.type })),
    past: hist.filter((h) => h.title.includes(name) || h.sub.includes(name)).slice(0, 20).map((h) => ({ on: local(h.at).date, text: h.title })),
  };
}
/** Drafts, and what is still to be billed, for the page with all invoices. */
export async function loadDrafts(s: Session) {
  const [bills, cons] = await Promise.all([getBills(s.company.id), getContractors(s.company.id, s.side)]), by = new Map(cons.map((c) => [c.id, c]));
  return bills.filter((i) => i.status === "draft" && by.has(i.contractorId)).map((i) => ({ id: i.id, who: by.get(i.contractorId)!.name, period: i.period, amount: i.amount, currency: by.get(i.contractorId)!.currency, lines: i.lines.length }));
}
export async function loadRequests(s: Session) {
  const [list, budgets, stock] = await Promise.all([getRequests(s.company.id), getBudgets(s.company.id), getStock(s.company.id)]), name = (x: number) => s.sites.find((y) => y.id === x)?.name ?? "";
  return { rows: list.map((q) => { const words = q.title.toLowerCase().split(/[\s,]+/).filter((w) => w.length > 3); return { ...q, at: q.at.toISOString(), decidedAt: q.decidedAt?.toISOString() ?? null, site: name(q.siteId), budget: budgets.find((b) => b.id === q.budgetId)?.name ?? null, here: q.status === "open" || q.status === "approved" ? stock.filter((x) => x.onHand > 0 && words.some((w) => x.name.toLowerCase().includes(w))).slice(0, 5).map((x) => ({ id: x.id, name: x.name, onHand: x.onHand, unit: x.unit, site: name(x.siteId) })) : [] }; }) };
}
export async function loadBudgets(s: Session) {
  const id = s.company.id, [list, spent, rentals] = await Promise.all([getBudgets(id), spending(id, s.company.fxRate), getRentals(id, "in")]), on = today();
  return { rows: list.map((b) => ({ ...b, closedAt: b.closedAt?.toISOString() ?? null, ...spent.get(b.id)!, id: b.id, items: rentals.filter((r) => r.budgetId === b.id).map((r) => ({ id: r.id, name: r.name, code: r.code, cost: hireCost(r, on).cost, currency: r.currency })) })) };
}
export async function loadCounts(s: Session) {
  const [list, stock] = await Promise.all([(await getDb()).counts.find({ companyId: s.company.id }, { sort: { id: -1 }, limit: 50 }), getStock(s.company.id)]), by = new Map(stock.map((x) => [x.id, x]));
  return { rows: list.map((n) => ({ id: n.id, siteId: n.siteId, site: s.sites.find((x) => x.id === n.siteId)?.name ?? "", status: n.status, by: n.by, byId: n.byId, at: n.at.toISOString(), approvedBy: n.approvedBy, rows: n.rows.map((r) => ({ ...r, name: by.get(r.stockId)?.name ?? "Removed", code: by.get(r.stockId)?.code ?? "", unit: by.get(r.stockId)?.unit ?? "" })) })) };
}
/** What can go on the next invoice of each client, for the pop-up that makes one. */
export async function loadUnbilled(s: Session) {
  if (s.side !== "out" || !can(s.user.role, "Service charges", "Edit")) return [];
  const id = s.company.id, on = today(), [rentals, tickets, bills] = await Promise.all([getRentals(id, "out"), getTickets(id), getBills(id)]);
  return [
    ...rentals.flatMap((r) => openDays(r, bills, on).map((d) => ({ key: `r${r.id}:${d.from}`, contractorId: r.contractorId, rentalId: r.id as number | null, ticketId: null as number | null, title: r.name, sub: `${r.code}, ${rangeText(d)}`, from: d.from, to: d.to, amount: d.cost, currency: r.currency, terms: { startOn: r.startOn, endOn: r.endOn, returnedOn: r.returnedOn, dayRate: r.dayRate, standbyRate: r.standbyRate, rates: r.rates, marks: r.marks, countLast: r.countLast, breakdownPct: r.breakdownPct } as Terms | null }))),
    ...tickets.filter((t) => t.status === "signed" && !t.replacedBy && !isBilled(t.id, bills)).map((t) => ({ key: `t${t.id}`, contractorId: t.contractorId, rentalId: null, ticketId: t.id as number | null, title: `Job ticket ${t.number}`, sub: t.work.slice(0, 80), from: t.on, to: t.on, amount: ticketAmount(t), currency: t.currency, terms: null })),
  ];
}
