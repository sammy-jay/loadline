import { cookies } from "next/headers";
import type { Session } from "@/lib/auth";
import { getDb } from "@/db";
import { decisions, type Decision } from "./decisions";
import { canSeeActivity } from "./activity";
import { getAgo, getBackloads, getContractors, getDeliveries, getRentals, getStock } from "./tables";
import { can } from "@/lib/roles";
import { now, today } from "@/lib/clock";
import { addDays, dayNumber, daysBetween, local, moment, monthName, wdm, weekday, weekdayShort } from "@/lib/dates";
import { dueState, stockState, voyage } from "@/lib/calc";
import { convert, does, firstWord, litres, money, plural, tonnes, total } from "@/lib/format";
import { dayOf } from "@/lib/hire";
import { findings, getEquipment } from "./finder";
import { hasPage, words } from "@/lib/sides";
import type { OverviewData } from "@/app/(app)/overview/view";

/** What the overview shows. */
export async function loadOverview(s: Session): Promise<{ data: OverviewData }> {
  const { company, sites, user } = s;
  const id = company.id, on = today();
  const ours = s.side === "in";
  // A page that is switched off, or that the other kind of company has, is not here either.
  const off = (x: string) => (x === "Backload" ? !hasPage(company, s.side, "backload") : x === "AGO tracker" ? !hasPage(company, s.side, "ago") : x === "Inventory" ? !hasPage(company, s.side, "inventory") : false);
  const see = (x: Parameters<typeof can>[1]) => can(user.role, x, "View") && !off(x);
  const db = await getDb();
  const [needs, rentals, contractors, deliveries, backloads, ago, stock, log] = await Promise.all([
    decisions(s), getRentals(id, s.side), getContractors(id, s.side), getDeliveries(id), getBackloads(id), getAgo(id, company.agoMinimum), getStock(id),
    db.activity.find({ companyId: id, at: { $gte: moment(on) } }, { sort: { at: 1, id: 1 } }),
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
  // Every item, for the list a phone shows. The rows above leave out what would overlap.
  const agenda: OverviewData["agenda"] = [];
  const row = (kind: string, items: { on: string; text: string; tone: string; href: string; span?: number; tight?: string }[]) => {
    const chips: Chip[] = [];
    const list = items.map((i) => ({ ...i, n: daysBetween(on, i.on) })).filter((i) => i.n >= 0 && i.n < 14).sort((a, b) => a.n - b.n);
    agenda.push(...list.map((i) => ({ day: i.n, kind, text: i.text, tone: i.tone, href: i.href })));
    list.forEach((i, k) => {
      const last = chips.at(-1);
      if (last && last.col + last.span > i.n + 2) return;
      const gap = (list.slice(k + 1).find((x) => x.n > i.n)?.n ?? 14) - i.n;
      const tight = i.tight !== undefined && gap <= 2;
      chips.push({ col: i.n + 2, span: Math.min(tight ? 1 : i.span ?? 2, 14 - i.n, Math.max(1, gap)), text: tight ? i.tight! : i.text, tone: i.tone, href: i.href });
    });
    return chips;
  };
  const weeks: OverviewData["weeks"] = [], week = (label: string, items: Parameters<typeof row>[1]) => weeks.push({ label, chips: row(label, items) });
  if (see("Rentals")) week("Hires", rentals.filter((r) => !r.returnedOn).map((r) => ({ on: r.endOn, text: does(r.shortName, "end"), tight: firstWord(r.shortName), tone: "hire", href: `/rentals?id=${r.id}` })));
  if (see("Service charges")) week(words(s.side).bills, contractors.flatMap((c) => c.invoices.filter((i) => i.balance > 0).map((i) => ({ on: i.dueOn, text: c.shortName, tone: "pay", href: `/bills/${i.id}` }))));
  if (ours) week("Field", [
    ...(see("Backload") ? backloads.filter((b) => b.status !== "received").map((b) => ({ on: b.sailOn, text: b.number, tone: "boat", href: `/backload/${b.id}` })) : []),
    ...deliveries.filter((d) => d.status === "expected").map((d) => ({ on: d.dueOn, text: d.label.split(",")[0], tone: "", href: d.stockId ? `/inventory?id=${d.stockId}` : "/calendar" })),
  ]);
  if (see("AGO tracker")) week("AGO", ago.filter((a) => a.minimumOn).map((a) => ({ on: a.minimumOn!, text: "Below minimum", tone: "late", href: "/ago", span: 3 })));

  // Money owed, in dollars
  const owed = { late: 0, soon: 0, later: 0 };
  for (const c of contractors) for (const i of c.invoices) { const k = dueState(i.balance, i.dueOn, on).key; if (k !== "settled") owed[k] += Math.round(convert(i.balance, c.currency, "USD", company.fxRate) / 100) * 100; }

  const tips = see("Rentals") ? await findings(s) : [], saving = tips.filter((t) => t.perDay > 0), sumUp = (x: { minor: number; currency: "USD" | "NGN" }[]) => total(x, "USD", company.fxRate);
  const gear = ours || !see("Rentals") ? [] : (await getEquipment(id)).filter((e) => !e.retiredAt), running = rentals.filter((r) => !r.returnedOn && r.startOn <= on), busy = new Set(running.map((r) => r.equipmentId));
  // Today, from the log and the vessel's own times
  const events = log.filter((a) => a.short && canSeeActivity(user.role, a)).map((a) => ({ at: a.at, text: a.short!, ahead: false }));
  if (see("Backload")) for (const b of backloads) {
    if (b.departedAt && local(b.departedAt).date === on) events.push({ at: b.departedAt, text: `${b.vessel.replace(/^MV /, "")} sailed`, ahead: false });
    if (b.status === "sailing" && b.dueAt && local(b.dueAt).date === on) events.push({ at: b.dueAt, text: `Due at ${b.to.port}`, ahead: b.dueAt > now() });
  }
  const data: OverviewData = {
    companyId: id, startHidden: (await cookies()).get("start")?.value === String(id),
    title: `${weekday(on)} ${dayNumber(on)} ${monthName(on)}`, needs, days: days.map((d, n) => (n ? `${weekdayShort(d)} ${dayNumber(d)}` : "Today")), weeks, agenda,
    yard: yard ? { name: yard.name, lines: [see("Inventory") ? (low ? `${plural(low, "material")} low` : stock.some((x) => x.siteId === yard.id) ? "Stock is above minimum" : "No stock yet") : "", due ? (due.date < on ? `Load was due ${wdm(due.date)}` : `Next load ${due.date === on ? due.time : wdm(due.date)}`) : next && see("Backload") ? `Next load ${wdm(next.sailOn)}` : ""].filter(Boolean) } : null,
    field: field ? { name: field.name, ago: tanks?.tanks.length && see("AGO tracker") ? `${litres(tanks.litres)} of AGO` : "", minimum: tanks?.minimumOn && see("AGO tracker") ? (tanks.minimumOn === on ? "Below the minimum now" : `Minimum on ${wdm(tanks.minimumOn)}`) : "" } : null,
    ship: sailing ? { id: sailing.id, vessel: sailing.vessel, note: `${sailing.number}, ${plural(sailing.lines.length, "unit")}, ${tonnes(sailing.kg)}`, port: firstWord(sailing.to.port), at: voyage(sailing.departedAt!, sailing.dueAt!, now()) } : null,
    save: ours && saving.length ? { perDay: sumUp(saving.map((t) => ({ minor: t.perDay, currency: t.currency }))), n: saving.length } : null,
    out: ours ? null : {
      income: running.length && see("Service charges") ? sumUp(running.map((r) => ({ minor: dayOf(r, on).rate, currency: r.currency }))) : null, unbilled: see("Service charges") ? sumUp(tips.map((t) => ({ minor: t.amount, currency: t.currency }))) : null,
      tips: see("Service charges") ? tips.slice(0, 4).map((t) => ({ key: t.key, title: t.title, who: t.who, amount: money(t.amount, t.currency) })) : [], gear: gear.length ? { all: gear.length, out: gear.filter((e) => busy.has(e.id)).length, free: gear.filter((e) => !busy.has(e.id)).map((e) => ({ id: e.id, name: e.name, code: e.code })) } : null,
    },
    owed: see("Service charges") ? { total: money(owed.late + owed.soon + owed.later, "USD"), parts: [owed.late, owed.soon, owed.later], text: [owed.late, owed.soon, owed.later].map((x) => money(x, "USD")) } : null,
    today: events.sort((a, b) => a.at.getTime() - b.at.getTime()).map((e) => ({ time: local(e.at).time, text: e.text, ahead: e.ahead })),
  };
  return { data };
}
