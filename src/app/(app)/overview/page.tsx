import type { Metadata } from "next";
import { and, asc, eq, gte } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import { decisions } from "@/data/decisions";
import { canSeeActivity } from "@/data/activity";
import { getAgo, getBackloads, getContractors, getDeliveries, getRentals, getStock } from "@/data/tables";
import { can } from "@/lib/roles";
import { now, today } from "@/lib/clock";
import { addDays, dayNumber, daysBetween, local, moment, monthName, wdm, weekday, weekdayShort } from "@/lib/dates";
import { dueState, stockState, voyage } from "@/lib/calc";
import { convert, does, firstWord, litres, money, plural, tonnes } from "@/lib/format";
import { Overview, type OverviewData } from "./view";

export const metadata: Metadata = { title: "Overview" };

export default async function Page() {
  const s = await requireSession();
  const { company, sites, user } = s;
  const id = company.id, on = today();
  const see = (x: Parameters<typeof can>[1]) => can(user.role, x, "View");
  const db = await getDb();
  const [needs, rentals, contractors, deliveries, backloads, ago, stock, log] = await Promise.all([
    decisions(s), getRentals(id), getContractors(id), getDeliveries(id), getBackloads(id), getAgo(id, company.agoMinimum), getStock(id),
    db.select().from(t.activity).where(and(eq(t.activity.companyId, id), gte(t.activity.at, moment(on)))).orderBy(asc(t.activity.at), asc(t.activity.id)),
  ]);

  // The picture: one yard, one field site and the load between them.
  const yard = sites.find((x) => x.kind === "yard"), field = ago[0]?.site ?? sites.find((x) => x.kind === "field"), tanks = ago[0];
  const sailing = see("Backload") ? backloads.find((b) => b.status === "sailing") : undefined;
  const low = yard ? stock.filter((x) => x.siteId === yard.id && stockState(x).key === "low").length : 0;
  const due = sailing?.dueAt ? local(sailing.dueAt) : null;
  const next = backloads.filter((b) => b.sailOn >= on && b.status !== "received" && b.status !== "sailing").at(-1);

  // Next two weeks
  const days = Array.from({ length: 14 }, (_, n) => addDays(on, n));
  type Chip = { col: number; span: number; text: string; tone: string; href: string };
  const row = (items: { on: string; text: string; tone: string; href: string; span?: number; tight?: string }[]) => {
    const chips: Chip[] = [];
    const list = items.map((i) => ({ ...i, n: daysBetween(on, i.on) })).filter((i) => i.n >= 0 && i.n < 14).sort((a, b) => a.n - b.n);
    list.forEach((i, k) => {
      const last = chips.at(-1);
      if (last && last.col + last.span > i.n + 2) return;
      const gap = (list.slice(k + 1).find((x) => x.n > i.n)?.n ?? 14) - i.n;
      const tight = i.tight !== undefined && gap <= 2;
      chips.push({ col: i.n + 2, span: Math.min(tight ? 1 : i.span ?? 2, 14 - i.n, Math.max(1, gap)), text: tight ? i.tight! : i.text, tone: i.tone, href: i.href });
    });
    return chips;
  };
  const weeks: OverviewData["weeks"] = [];
  if (see("Rentals")) weeks.push({ label: "Rentals", chips: row(rentals.filter((r) => !r.returnedOn).map((r) => ({ on: r.endOn, text: does(r.shortName, "end"), tight: firstWord(r.shortName), tone: "hire", href: `/rentals?id=${r.id}` }))) });
  if (see("Service charges")) weeks.push({ label: "Payments", chips: row(contractors.flatMap((c) => c.invoices.filter((i) => i.balance > 0).map((i) => ({ on: i.dueOn, text: c.shortName, tone: "pay", href: `/contractors/${c.id}` })))) });
  weeks.push({ label: "Field", chips: row([
    ...(see("Backload") ? backloads.filter((b) => b.status !== "received").map((b) => ({ on: b.sailOn, text: b.number, tone: "boat", href: `/backload/${b.id}` })) : []),
    ...deliveries.filter((d) => d.status === "expected").map((d) => ({ on: d.dueOn, text: d.label.split(",")[0], tone: "", href: d.stockId ? `/inventory?id=${d.stockId}` : "/calendar" })),
  ]) });
  if (see("AGO tracker")) weeks.push({ label: "AGO", chips: row(ago.filter((a) => a.minimumOn).map((a) => ({ on: a.minimumOn!, text: "Below minimum", tone: "late", href: "/ago", span: 3 }))) });

  // Money owed, in dollars
  const owed = { late: 0, soon: 0, later: 0 };
  for (const c of contractors) for (const i of c.invoices) { const k = dueState(i.balance, i.dueOn, on).key; if (k !== "settled") owed[k] += Math.round(convert(i.balance, c.currency, "USD", company.fxRate) / 100) * 100; }

  // Today, from the log and the vessel's own times
  const events = log.filter((a) => a.short && canSeeActivity(user.role, a)).map((a) => ({ at: a.at, text: a.short!, ahead: false }));
  if (see("Backload")) for (const b of backloads) {
    if (b.departedAt && local(b.departedAt).date === on) events.push({ at: b.departedAt, text: `${b.vessel.replace(/^MV /, "")} sailed`, ahead: false });
    if (b.status === "sailing" && b.dueAt && local(b.dueAt).date === on) events.push({ at: b.dueAt, text: `Due at ${b.to.port}`, ahead: b.dueAt > now() });
  }
  const data: OverviewData = {
    title: `${weekday(on)} ${dayNumber(on)} ${monthName(on)}`, needs, days: days.map((d, n) => (n ? `${weekdayShort(d)} ${dayNumber(d)}` : "Today")), weeks,
    yard: yard ? { name: yard.name, lines: [see("Inventory") ? (low ? `${plural(low, "material")} low` : "Stock is above minimum") : "", due ? `Next load ${due.date === on ? due.time : wdm(due.date)}` : next && see("Backload") ? `Next load ${wdm(next.sailOn)}` : ""].filter(Boolean) } : null,
    field: field ? { name: field.name, ago: tanks?.tanks.length && see("AGO tracker") ? `${litres(tanks.litres)} of AGO` : "", minimum: tanks?.minimumOn && see("AGO tracker") ? (tanks.minimumOn === on ? "Below the minimum now" : `Minimum on ${wdm(tanks.minimumOn)}`) : "" } : null,
    ship: sailing ? { id: sailing.id, vessel: sailing.vessel, note: `${sailing.number}, ${plural(sailing.lines.length, "unit")}, ${tonnes(sailing.kg)}`, port: firstWord(sailing.to.port), at: voyage(sailing.departedAt!, sailing.dueAt!, now()) } : null,
    owed: see("Service charges") ? { total: money(owed.late + owed.soon + owed.later, "USD"), parts: [owed.late, owed.soon, owed.later], text: [owed.late, owed.soon, owed.later].map((x) => money(x, "USD")) } : null,
    today: events.sort((a, b) => a.at.getTime() - b.at.getTime()).map((e) => ({ time: local(e.at).time, text: e.text, ahead: e.ahead })),
  };
  return <Overview data={data} />;
}
