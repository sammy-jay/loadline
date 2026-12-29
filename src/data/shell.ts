import { and, eq } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Session } from "@/lib/auth";
import type { Currency, Role } from "@/db/schema";
import { can } from "@/lib/roles";
import { now, today } from "@/lib/clock";
import { dueState } from "@/lib/calc";
import { addDays } from "@/lib/dates";
import { decisions, type Decision } from "./decisions";
import { getAgo, getAgoServices, getAgoUses, getBackloads, getContractors, getDeliveries, getRentals, getStock, getTanks } from "./tables";

export type Refs = Awaited<ReturnType<typeof loadShell>>;

/** What the menu, the pop-ups and the offline copy need on every page. */
export async function loadShell(s: Session) {
  const id = s.company.id;
  const db = await getDb();
  const money = can(s.user.role, "Service charges", "View");
  const [rentals, contractors, stock, tanks, deliveries, backloads, ago, services, uses, people, needs, tasks, schedules] = await Promise.all([
    getRentals(id), getContractors(id), getStock(id), getTanks(id), getDeliveries(id), getBackloads(id), getAgo(id, s.company.agoMinimum), getAgoServices(id), getAgoUses(id),
    db.select({ id: t.users.id, name: t.users.name, email: t.users.email, role: t.users.role, siteId: t.users.siteId }).from(t.users).where(and(eq(t.users.companyId, id), eq(t.users.status, "active"))).orderBy(t.users.id),
    decisions(s), db.select().from(t.tasks).where(eq(t.tasks.companyId, id)),
    db.select().from(t.reportSchedules).where(eq(t.reportSchedules.companyId, id)).orderBy(t.reportSchedules.id),
  ]);
  const on = today();
  const alerts = needs.filter((d) => d.alert);
  return {
    today: on, now: now().toISOString(), demo: !!process.env.DEMO_NOW,
    user: s.user as { id: number; name: string; email: string; role: Role; siteId: number | null; readAlerts: string[] },
    company: { name: s.company.name, field: s.company.field, fxRate: s.company.fxRate, agoMinimum: s.company.agoMinimum, warnDays: s.company.warnDays, currencies: s.company.currencies },
    sites: s.sites, people,
    counts: {
      rentals: rentals.filter((r) => !r.returnedOn).length, inventory: stock.length, backload: backloads.filter((b) => b.status === "sailing").length,
      late: contractors.reduce((n, c) => n + c.invoices.filter((i) => dueState(i.balance, i.dueOn, on).key === "late").length, 0),
    },
    alerts, unread: alerts.some((a) => !s.user.readAlerts.includes(a.key)),
    contractors: contractors.map((c) => ({ id: c.id, name: c.name, shortName: c.shortName, currency: c.currency as Currency, contactName: c.contactName, contactEmail: c.contactEmail, contractNo: c.contractNo, service: c.service })),
    rentals: rentals.filter((r) => !r.returnedOn).map((r) => ({
      id: r.id, code: r.code, name: r.name, shortName: r.shortName, serial: r.serial, waybill: r.waybill, contractorId: r.contractorId, siteId: r.siteId,
      startOn: r.startOn, endOn: r.endOn, currency: r.currency, dayRate: r.dayRate, asked: !!r.offHireAskedAt,
    })),
    stock: stock.map((x) => ({ id: x.id, name: x.name, shortName: x.shortName, unit: x.unit, serial: x.serial, siteId: x.siteId, onHand: x.onHand, minimum: x.minimum, atRepair: x.atRepair })),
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
    backloads: backloads.filter((b) => b.status !== "received").map(({ from, to, ...b }) => ({ ...b, from: from.name, to: to.name, fromPort: from.port, toPort: to.port })),
    tasks: tasks.filter((x) => !x.doneAt), schedules,
    can: {
      rentals: can(s.user.role, "Rentals", "Edit"), money: can(s.user.role, "Service charges", "Edit"), seeMoney: money,
      inventory: can(s.user.role, "Inventory", "Edit"), ago: can(s.user.role, "AGO tracker", "Edit"), backload: can(s.user.role, "Backload", "Edit"),
      sign: can(s.user.role, "Backload", "Sign"), seeBackload: can(s.user.role, "Backload", "View"), people: can(s.user.role, "People and roles", "Full"),
      schedule: s.user.role !== "Viewer" && s.user.role !== "Field",
    },
  };
}
export type { Decision };
