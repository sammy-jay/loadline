import { getDb } from "@/db";
import type { Session } from "@/lib/auth";
import type { Currency } from "@/db/schema";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { dueState } from "@/lib/calc";
import { addDays } from "@/lib/dates";
import { standingOf } from "@/billing/state";
import { aiOn } from "@/ai/run";
import { decisions, type Decision } from "./decisions";
import { getAsks, getShares } from "./share";
import { getBudgets, getEquipment, getRequests } from "./finder";
import { loadUnbilled } from "./views-more";
import { hasPage, PAGES, sidesOf, type PageKey } from "@/lib/sides";
import { getAgo, getAgoServices, getAgoUses, getBackloads, getContractors, getDeliveries, getRentals, getStock, getTanks } from "./tables";

export type Refs = Awaited<ReturnType<typeof loadShell>>;

/** What the menu, the pop-ups and the offline copy need on every page. */
export async function loadShell(s: Session) {
  const id = s.company.id;
  const db = await getDb();
  const money = can(s.user.role, "Service charges", "View");
  const [rentals, contractors, stock, tanks, deliveries, backloads, ago, services, uses, people, needs, tasks, schedules, notices, billing] = await Promise.all([
    getRentals(id, s.side), getContractors(id, s.side), getStock(id), getTanks(id), getDeliveries(id), getBackloads(id), getAgo(id, s.company.agoMinimum), getAgoServices(id), getAgoUses(id),
    db.users.find({ companyId: id, status: "active" }, { sort: { id: 1 } }),
    decisions(s), db.tasks.find({ companyId: id }),
    db.reportSchedules.find({ companyId: id }, { sort: { id: 1 } }),
    db.notices.find({ companyId: { $in: [null, id] }, endedAt: null }, { sort: { id: -1 }, limit: 20 }),
    standingOf(db, id),
  ]);
  const on = today(), me = await db.users.one({ id: s.user.id }), sides = sidesOf(s.company.kind), hire = can(s.user.role, "Rentals", "View");
  const [asks, budgets, requests, equipment, unbilled] = await Promise.all([hire ? getAsks(id, s.company.kind) : [], s.side === "in" ? getBudgets(id) : [], s.side === "in" ? getRequests(id) : [], s.side === "out" ? getEquipment(id) : [], loadUnbilled(s)]);
  const shared = new Map([...(await getShares(id))].filter(([, v]) => v.agreed && v.stopped === null).map(([k, v]) => [k, v.with]));
  const alerts = needs.filter((d) => d.alert);
  return {
    notices: notices.filter((n) => !n.until || n.until > new Date()).slice(0, 3).map(({ id, text, tone }) => ({ id, text, tone })),
    today: on,
    billing: { state: billing.state, until: billing.until, lockOn: billing.lockOn, renews: !!billing.own?.card },
    user: s.user,
    side: s.side, sides, pages: (Object.keys(PAGES) as PageKey[]).filter((p) => hasPage(s.company, s.side, p)),
    unconfirmed: !!me && !me.verifiedAt, sample: !!s.company.sampleAt, second: !!me?.second?.on, ai: aiOn(s),
    asks, budgets: budgets.filter((b) => !b.closedAt).map((b) => ({ id: b.id, name: b.name, currency: b.currency })), unbilled,
    requests: requests.filter((q) => q.status === "open" || q.status === "approved").map((q) => ({ id: q.id, number: q.number, title: q.title, status: q.status, siteId: q.siteId, days: q.days, budgetId: q.budgetId, neededOn: q.neededOn, byId: q.byId })),
    equipment: equipment.filter((e) => !e.retiredAt).map((e) => ({ id: e.id, code: e.code, name: e.name, serial: e.serial, dayRate: e.dayRate, standbyRate: e.standbyRate, currency: e.currency, certificateOn: e.certificateOn, out: rentals.some((r) => r.equipmentId === e.id && !r.returnedOn && r.startOn <= on) })),
    company: { countLast: s.company.countLast, standbyDays: s.company.standbyDays, payDays: s.company.payDays, taxes: s.company.taxes, name: s.company.name, field: s.company.field, fxRate: s.company.fxRate, agoMinimum: s.company.agoMinimum, warnDays: s.company.warnDays, currencies: s.company.currencies },
    sites: s.sites, people: people.map(({ id, name, email, role, siteId }) => ({ id, name, email, role, siteId })),
    counts: {
      rentals: rentals.filter((r) => !r.returnedOn).length, inventory: stock.length, backload: backloads.filter((b) => b.status === "sailing").length,
      late: contractors.reduce((n, c) => n + c.invoices.filter((i) => dueState(i.balance, i.dueOn, on).key === "late").length, 0),
    },
    alerts, unread: alerts.some((a) => !s.user.readAlerts.includes(a.key)),
    contractors: contractors.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, currency: c.currency as Currency, contactName: c.contactName, contactEmail: c.contactEmail, contractNo: c.contractNo, service: c.service, linkId: c.linkId, countLast: c.countLast, breakdownPct: c.breakdownPct, contractValue: c.contractValue, endsOn: c.endsOn, address: c.address })),
    rentals: rentals.filter((r) => !r.returnedOn).map((r) => ({
      id: r.id, code: r.code, name: r.name, shortName: r.shortName, serial: r.serial, waybill: r.waybill, contractorId: r.contractorId, siteId: r.siteId,
      startOn: r.startOn, endOn: r.endOn, currency: r.currency, dayRate: r.dayRate, asked: !!r.offHireAskedAt, returnedOn: r.agreedOff, standbyRate: r.standbyRate, rates: r.rates, marks: r.marks, countLast: r.countLast, breakdownPct: r.breakdownPct, equipmentId: r.equipmentId, budgetId: r.budgetId, note: r.note, buyPrice: r.buyPrice, what: r.what, shared: shared.get(r.id) ?? null,
    })),
    /** Hires that ended lately, because their last bill comes afterwards. */
    ended: rentals.filter((r) => r.returnedOn && r.returnedOn >= addDays(on, -120)).map((r) => ({ id: r.id, code: r.code, name: r.name, shortName: r.shortName, contractorId: r.contractorId })),
    stock: stock.map((x) => ({ id: x.id, name: x.name, shortName: x.shortName, unit: x.unit, serial: x.serial, siteId: x.siteId, onHand: x.onHand, minimum: x.minimum, atRepair: x.atRepair, changedBy: x.changedBy })),
    tanks,
    deliveries: deliveries.filter((d) => d.status !== "received"),
    invoices: money ? contractors.flatMap((c) => c.invoices.filter((i) => i.balance > 0).map((i) => ({ id: i.id, contractorId: c.id, number: i.number, period: i.period, balance: i.balance, dueOn: i.dueOn, currency: c.currency }))) : [],
    short: ago.flatMap((a) => a.deliveries.filter((d) => d.status !== "ok").map((d) => ({ id: d.id, on: d.on, litres: d.litres, short: d.short, waybill: d.waybill, supplier: d.supplier, site: a.site.name }))),
    // The last month is enough to fill in the end-of-day form, also without a connection.
    ago: ago.map((a) => ({
      siteId: a.site.id, room: a.capacity - a.litres, litres: a.litres,
      days: a.days.filter((d) => d.on >= addDays(on, -31)).map((d) => ({ on: d.on, used: d.used })), uses: uses.filter((u) => u.siteId === a.site.id && u.on >= addDays(on, -31)).map(({ siteId: _, ...u }) => u),
    })),
    services,
    backloads: backloads.filter((b) => b.status !== "received" || b.lines.some((l) => l.reason === "Waste" && !l.missing && !l.disposal)).map(({ from, to, ...b }) => ({ ...b, from: from.name, to: to.name, fromPort: from.port, toPort: to.port })),
    tasks: tasks.filter((x) => !x.doneAt), schedules,
    can: {
      rentals: can(s.user.role, "Rentals", "Edit"), money: can(s.user.role, "Service charges", "Edit"), seeMoney: money,
      inventory: can(s.user.role, "Inventory", "Edit"), ago: can(s.user.role, "AGO tracker", "Edit"), backload: can(s.user.role, "Backload", "Edit"),
      sign: can(s.user.role, "Backload", "Sign"), seeBackload: can(s.user.role, "Backload", "View"), people: can(s.user.role, "People and roles", "Full"), pay: can(s.user.role, "Billing", "Full"),
      full: can(s.user.role, "Rentals", "Full"), moneyFull: can(s.user.role, "Service charges", "Full"), tickets: can(s.user.role, "Job tickets", "Edit"), requests: can(s.user.role, "Requests", "Edit"), approve: can(s.user.role, "Requests", "Full"), stockFull: can(s.user.role, "Inventory", "Full"),
      schedule: s.user.role !== "Viewer" && s.user.role !== "Field",
    },
  };
}
export type { Decision };
