import type { Session } from "@/lib/auth";
import type { Currency, ReportKey } from "@/db/schema";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { dueState, stockState } from "@/lib/calc";
import { hireCost, lateCost, ratesNow } from "@/lib/hire";
import { addDays, addMonths, daysBetween, dm, dMonth, dMonthYear, dmy, local, monthStart, wdm } from "@/lib/dates";
import { convert, litres, money, num, plural, signed, tonnes, total, type ShowIn } from "@/lib/format";
import { PARTS, reportOf, reportsOf, type Part } from "@/lib/reports";
import { APP_NAME } from "@/lib/app";
import { words } from "@/lib/sides";
import { rateOn } from "./rates";
import { ahead, findings, getEquipment, runsOut, useOf } from "./finder";
import { paginate, type Block, type Cell, type Report } from "@/lib/report-model";
import { REASONS } from "@/components/steps";
import { getAgo, getAgoServices, getAgoUses, getBackloads, getContractors, getRentals, getStock } from "./tables";
import { listActivity } from "./activity-list";

export type ReportOptions = { report: ReportKey; from: string; to: string; siteId: number | null; showIn: ShowIn; parts: Part[]; contractorId: number | null };
const isDay = (x: string | null) => !!x && /^\d{4}-\d{2}-\d{2}$/.test(x) && !Number.isNaN(Date.parse(x));

/** Reads the choices from an address. Anything odd falls back to this month. */
export function readOptions(s: Session, get: (k: string) => string | null): ReportOptions & { period: string } {
  const on = today();
  const report = reportsOf(s.side).find((k) => k === get("report")) ?? ("monthly" as ReportKey);
  let period = get("period") ?? "", from = monthStart(on), to = on;
  if (isDay(get("from")) && isDay(get("to"))) { period = "dates"; [from, to] = [get("from")!, get("to")!].sort() as [string, string]; }
  else if (period === "7d") from = addDays(on, -6);
  else if (/^\d{4}-(0[1-9]|1[0-2])$/.test(period) && `${period}-01` <= on) { from = `${period}-01`; const last = addDays(addMonths(from, 1), -1); to = last < on ? last : on; }
  else period = on.slice(0, 7);
  if (to > on) to = on;
  if (from > to) from = to;
  if (daysBetween(from, to) > 366) from = addDays(to, -366);
  const parts = get("parts") === null ? reportOf(report, s.side).parts : (get("parts")!.split(",").filter((p) => Object.hasOwn(PARTS, p)) as Part[]);
  const site = s.sites.find((x) => String(x.id) === get("site"));
  const showIn = get("money") === "billed" ? "billed" : get("money") === "NGN" ? "NGN" : "USD";
  return { report, period, from, to, parts, siteId: site?.id ?? null, showIn, contractorId: Number(get("contractor")) || null };
}

/** Whether someone may have a part in a report. Money and backload are not for every role. */
export const mayHave = (s: Session, p: Part) => s.side in PARTS[p] && (!["contractors", "ages", "open"].includes(p) || can(s.user.role, "Service charges", "View")) && (p !== "backload" || can(s.user.role, "Backload", "View"));
/** "Mud tanks, 500 bbl, 4 off" becomes "Mud tanks, 4 off". */
const brief = (name: string) => { const p = name.split(", "); return p.length > 2 ? `${p[0]}, ${p.at(-1)}` : name; };
const COUNT = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export function periodText(from: string, to: string) {
  if (from === to) return dMonthYear(to);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${+from.slice(8)} to ${dMonthYear(to)}`;
  return `${from.slice(0, 4) === to.slice(0, 4) ? dMonth(from) : dMonthYear(from)} to ${dMonthYear(to)}`;
}

export async function buildReport(s: Session, o: ReportOptions): Promise<Report> {
  const id = s.company.id, rate = await rateOn(s, o.to), ours = s.side === "in", say = words(s.side), role = s.user.role, now = o.to >= today();
  const seeMoney = can(role, "Service charges", "View");
  const has = (p: Part) => o.parts.includes(p) && mayHave(s, p);
  // One subject gets every detail. A mix gets the short tables, so it stays on two pages.
  const full = o.parts.filter((p) => p !== "summary").length <= 1;
  const [rentals, contractors, stock, ago, loads, services, uses] = await Promise.all([getRentals(id, s.side), getContractors(id, s.side), getStock(id), getAgo(id, s.company.agoMinimum), getBackloads(id), getAgoServices(id), getAgoUses(id)]);
  const here = (x: number | null) => !o.siteId || x === o.siteId;
  const siteName = (x: number | null) => s.sites.find((y) => y.id === x)?.name ?? "";
  const conv = (minor: number, cur: Currency): [number, Currency] => (o.showIn === "billed" ? [minor, cur] : [Math.round(convert(minor, cur, o.showIn, rate) / 100) * 100, o.showIn]);
  const cash = (minor: number, cur: Currency, bold?: boolean): Cell => { const [n, c] = conv(minor, cur); return { v: money(n, c), n: n / 100, f: c, bold }; };
  const sum = (items: { minor: number; currency: Currency }[], bold?: boolean): Cell => {
    if (o.showIn !== "billed") { const n = Math.round(items.reduce((t, i) => t + convert(i.minor, i.currency, o.showIn as Currency, rate), 0) / 100) * 100; return { v: total(items, o.showIn, rate), n: n / 100, f: o.showIn, bold }; }
    const by = (["USD", "NGN"] as Currency[]).map((c) => [c, items.filter((i) => i.currency === c).reduce((t, i) => t + i.minor, 0)] as const).filter(([, n]) => n);
    if (by.length === 1) return { v: money(by[0][1], by[0][0]), n: by[0][1] / 100, f: by[0][0], bold };
    return { v: by.map(([c, n]) => money(n, c)).join(" + ") || "$0", bold };
  };
  const text = (c: Cell) => (typeof c === "string" ? c : c.v);
  const count = (n: number, bold?: boolean): Cell => ({ v: num(n), n, f: "number", bold });
  const day = (d: string | null): Cell => (d ? { v: d.slice(0, 4) === o.to.slice(0, 4) ? dm(d) : dmy(d), on: d } : "");

  const hired = rentals.filter((r) => here(r.siteId) && r.startOn <= o.to && (!r.returnedOn || r.returnedOn >= o.from)).map((r) => {
    const all = hireCost(r, o.to), past = lateCost(r, o.to);
    return { ...r, dayRate: ratesNow(r, o.to).dayRate, days: all.days, over: past.days, cost: all.cost, extra: past.cost, open: !r.returnedOn || r.returnedOn > o.to };
  });
  const open = hired.filter((r) => r.open), late = hired.filter((r) => r.over > 0), charging = late.filter((r) => r.open);
  const cost = (rows: typeof hired, k: "cost" | "extra" | "dayRate", bold?: boolean) => sum(rows.map((r) => ({ minor: r[k], currency: r.currency })), bold);
  const fields = ago.filter((a) => here(a.site.id)), inside = (d: string) => d >= o.from && d <= o.to;
  const days = fields.flatMap((a) => a.days.filter((d) => inside(d.on)).map((d) => ({ ...d, site: a.site.name })));
  const used = days.reduce((n, d) => n + d.used, 0);
  const gone = loads.filter((b) => inside(b.sailOn) && (b.departedAt || b.status === "sailing" || b.status === "received") && (here(b.fromSiteId) || here(b.toSiteId)));
  const units = gone.flatMap((b) => b.lines.map((l) => ({ ...l, b })));
  const owed = contractors.filter((c) => !o.contractorId || c.id === o.contractorId);
  const balance = sum(owed.map((c) => ({ minor: c.balance, currency: c.currency })));

  const front: Block[] = [], back: Block[] = [];
  if (has("summary")) {
    if (o.parts.includes("rentals") || !full) {
      const what = late.length === 1 ? "item" : "items", still = charging.length;
      const text1 = !late.length ? `Nothing ${now ? "is" : "was"} past its off-hire date.` : seeMoney ? `${ours ? `Late off-hire ${now ? "has cost" : "had cost"}` : `Days past the off-hire date ${now ? "have come to" : "had come to"}`} ${text(cost(late, "extra"))} ${now ? "so far" : `by ${dMonth(o.to)}`}.` : `${COUNT[late.length] ?? num(late.length)} ${what} went past the off-hire date.`;
      const text2 = still ? ` ${COUNT[still] ?? num(still)} item${still === 1 ? "" : "s"} ${now ? (still === 1 ? "is" : "are") : still === 1 ? "was" : "were"} still charging${seeMoney ? ` ${text(cost(charging, "dayRate"))} a day` : ""}.` : "";
      front.push({ k: "lead", text: text1 + text2 });
    }
    const items: { label: string; cell: Cell }[] = [];
    if (has("rentals")) {
      if (seeMoney) items.push({ label: "Hires to date", cell: cost(open, "cost") });
      if (full || !seeMoney) items.push({ label: "Items on hire", cell: count(open.length) });
      if (full && seeMoney) items.push({ label: ours ? "Running cost a day" : "Income a day", cell: cost(open, "dayRate") }, { label: ours ? "Late off-hire" : "Past off-hire", cell: cost(late, "extra") });
    }
    if (has("contractors")) items.push({ label: `${ours ? "Owed to contractors" : "Owed to you"}${now ? "" : " today"}`, cell: balance });
    if (has("ago")) items.push({ label: "AGO used", cell: { v: litres(used), n: used, f: "number" } });
    if (has("backload")) items.push({ label: "Units backloaded", cell: count(units.length) });
    if (items.length) front.push({ k: "figures", items });
  }

  if (has("ago")) {
    const got = fields.flatMap((a) => a.deliveries.filter((d) => inside(d.on)).map((d) => ({ ...d, site: a.site.name })));
    const dips = fields.flatMap((a) => a.dips.filter((d) => inside(d.on)));
    if (full) {
      const off = dips.reduce((n, d) => n + (d.litres - d.records), 0), n = new Set(days.map((d) => d.on)).size;
      front.push({ k: "figures", items: [{ label: "AGO used", cell: { v: litres(used), n: used, f: "number" } }, { label: "AGO received", cell: { v: litres(got.reduce((t, d) => t + d.litres, 0)), n: got.reduce((t, d) => t + d.litres, 0), f: "number" } }, { label: "Average a day", cell: { v: litres(n ? used / n : 0), n: n ? Math.round(used / n) : 0, f: "number" } }, { label: "Dip differences", cell: { v: `${signed(off)} L`, n: off, f: "number" } }] });
    }
    const span = daysBetween(o.from, o.to) + 1, step = span <= 10 ? 1 : span <= 42 ? 7 : Math.ceil(span / 6);
    const bars: { label: string; shown: string; value: number }[] = [];
    for (let a = o.from; a <= o.to; a = addDays(a, step)) {
      const z = addDays(a, step - 1) < o.to ? addDays(a, step - 1) : o.to, value = days.filter((d) => d.on >= a && d.on <= z).reduce((n, d) => n + d.used, 0);
      bars.push({ value, shown: `${num(value)} L`, label: a === z ? wdm(a).slice(0, 6) : a.slice(0, 7) === z.slice(0, 7) ? `${+a.slice(8)} to ${dm(z)}` : `${dm(a)} to ${dm(z)}` });
    }
    front.push({ k: "bars", title: step === 1 ? "AGO used each day" : step === 7 ? "AGO used each week" : "AGO used", items: bars });
    // A sheet of paper has room for six services. The smallest ones share the last column.
    const spent = uses.filter((u) => inside(u.on) && here(u.siteId)), sumOf = (k: number) => spent.reduce((n, u) => n + (u.serviceId === k ? u.litres : 0), 0);
    const own = services.filter((x) => sumOf(x.id) > 0), split = spent.reduce((n, u) => n + u.litres, 0), loose = used - split > 0.5;
    const big = own.length + (loose ? 1 : 0) > 6 ? [...own].sort((a, b) => sumOf(b.id) - sumOf(a.id)).slice(0, 5) : own;
    const cols = [...own.filter((x) => big.includes(x)).map((x) => ({ h: x.name, of: (d?: string) => spent.reduce((n, u) => n + (u.serviceId === x.id && (!d || u.on === d) ? u.litres : 0), 0) })),
      ...(big.length < own.length || loose ? [{ h: big.length < own.length ? "Other" : "Not split", of: (d?: string) => days.reduce((n, x) => n + (!d || x.on === d ? x.used : 0), 0) - spent.reduce((n, u) => n + (big.some((x) => x.id === u.serviceId) && (!d || u.on === d) ? u.litres : 0), 0) }] : [])];
    const dates = [...new Set(days.filter((d) => d.used > 0).map((d) => d.on))].sort();
    if (cols.length) front.push({ k: "table", title: "AGO by service", dense: true, empty: "", cols: [{ h: "Service", w: 40 }, { h: "Litres", w: 20, r: true }, { h: "A day", w: 20, r: true }, { h: "Share", w: 20, r: true }],
      rows: cols.map((x) => [x.h, count(x.of()), count(Math.round(x.of() / Math.max(1, dates.length))), x.of() / Math.max(1, used) < 0.01 ? "under 1%" : `${Math.round((x.of() / Math.max(1, used)) * 100)}%`]), total: ["Total", count(used, true), count(Math.round(used / Math.max(1, dates.length)), true), "100%"] });
    if (full) {
      // Each column gets room for its own heading.
      const short = (h: string) => (h.length > 16 ? `${h.slice(0, 15).trim()}…` : h), room = [...cols.map((x) => short(x.h).length + 4), 10], w = room.map((n) => Math.floor((n / room.reduce((a, b) => a + b, 0)) * 84));
      back.push({ k: "table", title: "Use by day and service", dense: true, empty: "Nothing was recorded in this period.", cols: [{ h: "Date", w: 100 - w.reduce((a, b) => a + b, 0) }, ...cols.map((x, n) => ({ h: short(x.h), w: w[n], r: true })), { h: "Total", w: w.at(-1)!, r: true }],
        rows: dates.map((d) => [{ v: wdm(d), on: d }, ...cols.map((x) => (x.of(d) ? count(x.of(d)) : "")), count(days.reduce((n, x) => n + (x.on === d ? x.used : 0), 0), true)]), total: dates.length ? ["Total", ...cols.map((x) => count(x.of(), true)), count(used, true)] : undefined });
      back.push({ k: "table", title: "Opening and closing stock", dense: true, empty: "Nothing was recorded in this period.", cols: [{ h: "Date", w: 20 }, { h: "Site", w: 20 }, { h: "Opening", w: 15, r: true }, { h: "Received", w: 15, r: true }, { h: "Used", w: 15, r: true }, { h: "Closing", w: 15, r: true }],
        rows: days.sort((a, b) => b.on.localeCompare(a.on)).map((d) => [{ v: wdm(d.on), on: d.on }, d.site, count(d.opening), count(d.received), count(d.used), count(d.closing)]),
        total: ["Total", "", "", count(days.reduce((n, d) => n + d.received, 0), true), count(used, true), ""] });
      back.push({ k: "table", title: "AGO received", dense: true, empty: "No AGO came in.", cols: [{ h: "Date", w: 20 }, { h: "Supplier", w: 28 }, { h: "Waybill", w: 18 }, { h: "Litres", w: 17, r: true }, { h: "Short", w: 17, r: true }],
        rows: got.map((d) => [{ v: wdm(d.on), on: d.on }, d.supplier, d.waybill ?? "", count(d.litres), count(d.short)]), total: got.length ? ["Total", "", "", count(got.reduce((n, d) => n + d.litres, 0), true), count(got.reduce((n, d) => n + d.short, 0), true)] : undefined });
      back.push({ k: "table", title: "Dip differences", dense: true, empty: "No dip readings were taken.", cols: [{ h: "Date", w: 20 }, { h: "Tank", w: 26 }, { h: "By dip", w: 18, r: true }, { h: "By records", w: 18, r: true }, { h: "Difference", w: 18, r: true }],
        rows: dips.map((d) => [{ v: wdm(d.on), on: d.on }, d.tank, count(d.litres), count(d.records), { v: signed(d.litres - d.records), n: d.litres - d.records, f: "number" }]) });
    }
  }
  if (has("rentals")) {
    if (late.length || full) front.push({ k: "table", title: "Past off-hire", empty: "Nothing is past its off-hire date.", cols: [{ h: "Equipment", w: seeMoney ? 34 : 44 }, { h: say.party, w: seeMoney ? 30 : 40 }, { h: "Days over", w: 16, r: true }, ...(seeMoney ? [{ h: ours ? "Extra cost" : "Comes to", w: 20, r: true }] : [])],
      rows: late.map((r) => [{ v: brief(r.name), bold: true }, r.contractor, count(r.over), ...(seeMoney ? [cash(r.extra, r.currency)] : [])]),
      total: late.length ? [{ v: "Total", bold: true }, "", count(late.reduce((n, r) => n + r.over, 0)), ...(seeMoney ? [cost(late, "extra", true)] : [])] : undefined });
    back.push({ k: "table", title: "Every item on hire", dense: true, empty: "Nothing was on hire in this period.", cols: [{ h: "Equipment", w: seeMoney ? 25 : 32 }, { h: say.party, w: seeMoney ? 21 : 26 }, { h: "Start", w: 11 }, { h: "Off-hire", w: 13 }, { h: "Days", w: seeMoney ? 7 : 18, r: true }, ...(seeMoney ? [{ h: "A day", w: 11, r: true }, { h: "Cost", w: 13, r: true }] : [])],
      rows: hired.map((r) => [r.open ? r.name : `${r.name} (back)`, r.contractor, day(r.startOn), day(r.returnedOn ?? r.endOn), count(r.days), ...(seeMoney ? [cash(r.dayRate, r.currency), cash(r.cost, r.currency)] : [])]),
      total: hired.length && seeMoney ? ["Total", "", "", "", "", cost(open, "dayRate", true), cost(hired, "cost", true)] : undefined });
  }
  if (has("stock")) {
    const held = stock.filter((x) => here(x.siteId)), low = held.filter((x) => stockState(x).key === "low");
    if (full) front.push({ k: "figures", items: [{ label: "Materials", cell: count(held.length) }, { label: "Below minimum", cell: count(low.length) }, { label: "At repair", cell: count(held.filter((x) => x.atRepair > 0).length) }] });
    (full ? front : back).push({ k: "table", title: "Below minimum", dense: true, empty: "Nothing is below its minimum.", cols: [{ h: "Material", w: 34 }, { h: "Site", w: 22 }, { h: "On hand", w: 15, r: true }, { h: "Minimum", w: 14, r: true }, { h: "To order", w: 15, r: true }],
      rows: low.map((x) => [x.name, siteName(x.siteId), count(x.onHand), count(x.minimum), count(x.minimum - x.onHand)]) });
    if (full) for (const site of s.sites.filter((x) => here(x.id))) {
      const rows = held.filter((x) => x.siteId === site.id);
      if (rows.length) back.push({ k: "table", title: `Held at ${site.name}`, dense: true, empty: "", cols: [{ h: "Material", w: 36 }, { h: "Serial or batch", w: 20 }, { h: "Unit", w: 10 }, { h: "On hand", w: 12, r: true }, { h: "Minimum", w: 11, r: true }, { h: "Status", w: 11, r: true }], rows: rows.map((x) => [x.name, x.serial, x.unit, count(x.onHand), count(x.minimum), stockState(x).label]) });
    }
  }
  if (has("backload")) {
    const kg = units.reduce((n, l) => n + l.kg, 0), weight = (n: number, bold?: boolean): Cell => ({ v: tonnes(n), n: n / 1000, f: "number", bold });
    if (full) front.push({ k: "figures", items: [{ label: "Loads", cell: count(gone.length) }, { label: "Units returned", cell: count(units.length) }, { label: "Weight", cell: weight(kg) }, { label: "Not received", cell: count(units.filter((l) => l.missing).length) }] });
    (full ? front : back).push({ k: "table", title: "Backload by reason", dense: true, empty: "Nothing was backloaded in this period.", cols: [{ h: "Reason", w: 40 }, { h: "Units", w: 30, r: true }, { h: "Weight", w: 30, r: true }],
      rows: REASONS.map(([r]) => ({ r, own: units.filter((l) => l.reason === r) })).filter((x) => x.own.length).map(({ r, own }) => [r, count(own.length), weight(own.reduce((n, l) => n + l.kg, 0))]), total: units.length ? ["Total", count(units.length, true), weight(kg, true)] : undefined });
    const waste = units.filter((l) => l.reason === "Waste" && !l.missing);
    if (full && waste.length) back.push({ k: "table", title: "Where the waste went", dense: true, empty: "", cols: [{ h: "Load", w: 12 }, { h: "Unit", w: 15 }, { h: "Contents", w: 25 }, { h: "Weight", w: 10, r: true }, { h: "Taken away by", w: 18 }, { h: "On", w: 8 }, { h: "Paper", w: 12, r: true }],
      rows: waste.map((l) => [l.b.number, l.unitNo, l.contents, weight(l.kg), l.disposal?.by ?? (l.b.status === "received" ? "At the yard" : "On its way"), l.disposal ? day(l.disposal.on) : "", l.disposal?.paper ?? ""]) });
    if (full) back.push({ k: "table", title: "Every unit", dense: true, empty: "", cols: [{ h: "Load", w: 11 }, { h: "Sailed", w: 10 }, { h: "Unit", w: 14 }, { h: "Contents", w: 27 }, { h: "Reason", w: 10 }, { h: "Weight", w: 10, r: true }, { h: "Outcome", w: 18, r: true }],
      rows: units.map((l) => [l.b.number, day(l.b.sailOn), l.unitNo, l.contents, l.reason, weight(l.kg), l.missing ? "Not received" : l.outcome ?? (l.b.status === "received" ? "Received" : "On its way")]) });
  }
  const statements: Block[][] = [], certified = ours ? "Certified" : "Invoiced";
  if (has("contractors")) {
    if (full) for (const c of owed) {
      const d = dueState(c.balance, c.next?.dueOn ?? null, today());
      const lead = !c.next ? `${c.name} ${ours ? "is fully paid" : "has paid everything"}.` : `${c.name} ${ours ? "is owed" : "owes"} ${text(cash(c.balance, c.currency))}. ${d.key === "late" ? `Invoice ${c.next.number ?? c.next.period} is ${plural(d.days, "day")} late` : `The next payment is due on ${dMonth(c.next.dueOn)}`}.`;
      const before = c.openingCertified || c.openingPaid ? [[`Before ${APP_NAME}`, "", "", cash(c.openingCertified, c.currency), cash(c.openingPaid, c.currency), cash(c.openingCertified - c.openingPaid, c.currency)] as Cell[]] : [];
      statements.push([{ k: "lead", text: lead }, { k: "figures", items: [{ label: "Contract", cell: c.contractNo }, ...(c.contractValue ? [{ label: "Contract value", cell: cash(c.contractValue, c.currency) }] : []), { label: certified, cell: cash(c.certified, c.currency) }, { label: "Paid", cell: cash(c.paid, c.currency) }, { label: "Balance", cell: cash(c.balance, c.currency) }] },
        { k: "table", title: "Invoices", dense: true, empty: "No invoices yet.", cols: [{ h: "Invoice", w: 18 }, { h: "For", w: 19 }, { h: "Due", w: 12 }, { h: certified, w: 17, r: true }, { h: "Paid", w: 17, r: true }, { h: "Balance", w: 17, r: true }],
          rows: [...before, ...c.invoices.map((i): Cell[] => [i.number ?? "No number", i.period, day(i.dueOn), cash(i.amount, c.currency), cash(i.paid, c.currency), cash(i.balance, c.currency)])], total: ["Total", "", "", cash(c.certified, c.currency, true), cash(c.paid, c.currency, true), cash(c.balance, c.currency, true)] }]);
    } else back.push({ k: "table", title: `${say.party} balances${now ? "" : " today"}`, dense: true, empty: `No ${say.parties.toLowerCase()} yet.`, cols: [{ h: say.party, w: 30 }, { h: certified, w: 19, r: true }, { h: "Paid", w: 19, r: true }, { h: "Balance", w: 19, r: true }, { h: "Due", w: 13, r: true }],
      rows: owed.map((c) => [c.name, cash(c.certified, c.currency), cash(c.paid, c.currency), cash(c.balance, c.currency), c.next ? day(c.next.dueOn) : "Settled"]),
      total: ["Total", sum(owed.map((c) => ({ minor: c.certified, currency: c.currency })), true), sum(owed.map((c) => ({ minor: c.paid, currency: c.currency })), true), sum(owed.map((c) => ({ minor: c.balance, currency: c.currency })), true), ""] });
  }
  if (has("use")) {
    const gear = (await getEquipment(id)).filter((e) => (!e.retiredAt || local(e.retiredAt).date >= o.from) && (!e.boughtOn || e.boughtOn <= o.to)), rows = gear.map((e) => ({ e, u: useOf(e, rentals, o.from, o.to) })).sort((a, b) => b.u.pct - a.u.pct);
    const whole = rows.reduce((n, x) => n + x.u.whole, 0), busy = rows.reduce((n, x) => n + x.u.earning, 0);
    if (full) front.push({ k: "figures", items: [{ label: "Items", cell: count(rows.length) }, { label: "Days on hire", cell: count(busy) }, { label: "Days idle", cell: count(whole - busy) }, { label: "On hire", cell: whole ? `${Math.round((busy / whole) * 100)}%` : "0%" }] });
    (full ? front : back).push({ k: "table", title: "Equipment use", dense: true, empty: "No equipment yet.", cols: [{ h: "Item", w: seeMoney ? 32 : 44 }, { h: "Code", w: 13 }, { h: "Days on hire", w: 14, r: true }, { h: "Days idle", w: 12, r: true }, { h: "On hire", w: seeMoney ? 11 : 17, r: true }, ...(seeMoney ? [{ h: "Income", w: 18, r: true }] : [])],
      rows: rows.map(({ e, u }) => [e.name, e.code, count(u.earning), count(u.idle), `${u.pct}%`, ...(seeMoney ? [cash(u.income, e.currency)] : [])]), total: rows.length ? ["Total", "", count(busy, true), count(whole - busy, true), whole ? `${Math.round((busy / whole) * 100)}%` : "", ...(seeMoney ? [sum(rows.map(({ e, u }) => ({ minor: u.income, currency: e.currency })), true)] : [])] : undefined });
  }
  if (has("ages")) {
    // Always as it stands today: what was unpaid on an earlier day is not kept.
    const on = today(), ages = [["Not due", -1e9, 0], ["1 to 30 days", 1, 30], ["31 to 60", 31, 60], ["61 to 90", 61, 90], ["Over 90", 91, 1e9]] as const, left = owed.map((c) => ({ c, open: c.invoices.filter((i) => i.balance > 0).map((i) => ({ i, late: daysBetween(i.dueOn, on) })) })).filter((x) => x.open.length);
    const at = (x: (typeof left)[number], [, a, z]: (typeof ages)[number]) => x.open.filter((y) => y.late >= a && y.late <= z).reduce((n, y) => n + y.i.balance, 0), all = (x: (typeof left)[number]) => x.open.reduce((n, y) => n + y.i.balance, 0);
    front.push({ k: "table", title: `${ours ? "What you owe" : "What you are owed"} today, by days late`, dense: true, empty: "Nothing is unpaid.", cols: [{ h: say.party, w: 24 }, ...ages.map(([h]) => ({ h, w: 12, r: true })), { h: "Total", w: 16, r: true }],
      rows: left.map((x) => [x.c.name, ...ages.map((a) => (at(x, a) ? cash(at(x, a), x.c.currency) : "")), cash(all(x), x.c.currency, true)]), total: left.length ? ["Total", ...ages.map((a) => sum(left.map((x) => ({ minor: at(x, a), currency: x.c.currency })), true)), sum(left.map((x) => ({ minor: all(x), currency: x.c.currency })), true)] : undefined });
    back.push({ k: "table", title: `Unpaid ${say.bills.toLowerCase()}`, dense: true, empty: "Nothing is unpaid.", cols: [{ h: say.party, w: 28 }, { h: say.bill, w: 18 }, { h: "Due", w: 14 }, { h: ours ? "Disputed" : "Promised", w: 16 }, { h: "Days late", w: 10, r: true }, { h: "Balance", w: 14, r: true }],
      rows: left.flatMap((x) => x.open.map((y) => ({ ...y, c: x.c }))).sort((a, b) => b.late - a.late).map(({ i, late, c }) => [c.name, i.number ?? i.period, day(i.dueOn), ours ? (i.dispute?.state === "open" ? "Yes" : "") : day(i.promisedOn), late > 0 ? count(late) : "", cash(i.balance, c.currency)]) });
  }
  if (has("open")) {
    const tips = await findings(s);
    (o.parts.includes("ages") || full ? front : back).push({ k: "table", title: "On no invoice yet", dense: true, empty: "Everything is billed.", cols: [{ h: "What", w: 50 }, { h: say.party, w: 30 }, { h: "Amount", w: 20, r: true }], rows: tips.map((t) => [t.title, t.who, cash(t.amount, t.currency)]), total: tips.length ? ["Total", "", sum(tips.map((t) => ({ minor: t.amount, currency: t.currency })), true)] : undefined });
  }
  if (has("ahead")) {
    const on = today(), months = ahead(rentals.filter((r) => here(r.siteId)), on), counted = rentals.filter((r) => here(r.siteId) && !r.returnedOn && !r.cancelledAt).length, some = months.some((m) => m.hires);
    if (seeMoney) {
      front.push({ k: "table", title: ours ? "Likely hire bill" : "Likely hire income", empty: "Nothing is on hire, so there is nothing to work out.", cols: [{ h: "Month", w: 34 }, { h: "Hires", w: 16, r: true }, { h: "Up to today", w: 25, r: true }, { h: "Whole month", w: 25, r: true }],
        rows: some ? months.map((m, n) => [{ v: dMonthYear(m.month).split(" ").slice(1).join(" "), bold: true }, count(m.hires), n ? "" : sum(m.cost.map((c) => ({ minor: c.sure, currency: c.currency }))), sum(m.cost.map((c) => ({ minor: c.amount, currency: c.currency })), true)]) : [] });
      if (some) front.push({ k: "note", text: `Worked out on ${dMonthYear(on)} from the ${plural(counted, "hire")} on record. Each one counts at its own day rates until its planned off-hire date. A hire that is late already counts to the end of the month. New hires are not in it.` });
    }
    if (ours && can(role, "Inventory", "View")) {
      const out = (await runsOut(id, on)).filter((x) => here(x.siteId));
      front.push({ k: "table", title: "Stock that runs out within 90 days", dense: true, empty: "Nothing, or too little was issued in the last 30 days to say.", cols: [{ h: "Material", w: 32 }, { h: "Site", w: 20 }, { h: "On hand", w: 14, r: true }, { h: "A week", w: 12, r: true }, { h: "Runs out", w: 22, r: true }], rows: out.map((x) => [x.name, siteName(x.siteId), count(x.onHand), { v: num(x.perWeek, 1), n: x.perWeek, f: "number" }, { v: dMonthYear(x.on), on: x.on }]) });
      if (out.length) front.push({ k: "note", text: "Goes by what was issued in the last 30 days. A material needs at least three movements to be listed." });
    }
    if (ours && can(role, "AGO tracker", "View")) front.push({ k: "table", title: "AGO", dense: true, empty: "No AGO is recorded.", cols: [{ h: "Site", w: 30 }, { h: "In the tanks", w: 20, r: true }, { h: "Used a day", w: 20, r: true }, { h: "Reaches the minimum", w: 30, r: true }], rows: fields.filter((a) => a.tanks.length).map((a) => [a.site.name, count(a.litres), a.average ? count(Math.round(a.average)) : "Too little data", a.minimumOn ? { v: a.minimumOn <= on ? "Now" : dMonthYear(a.minimumOn), on: a.minimumOn } : ""]) });
  }
  if (has("activity")) {
    const rows = await listActivity(s, o.from, o.to);
    back.push({ k: "table", title: "Activity log", dense: true, empty: "Nothing happened in this period.", cols: [{ h: "When", w: 15 }, { h: "Who", w: 16 }, { h: "What", w: 35 }, { h: "Before", w: 17 }, { h: "After", w: 17 }],
      rows: rows.map((a) => { const l = local(a.at); return [`${dm(l.date)}, ${l.time}`, a.who, a.sub ? `${a.title}, ${a.sub}` : a.title, a.before ?? "", a.after ?? ""]; }) });
  }

  const moneyShown = seeMoney && (["rentals", "contractors", "summary", "use", "ages", "open", "ahead"] as const).some(has);
  const mixed = o.showIn !== "billed" && moneyShown && [...hired.map((r) => r.currency), ...(has("contractors") || has("ages") || has("open") ? owed.map((c) => c.currency) : [])].some((c) => c !== o.showIn);
  const note: Block[] = mixed ? [{ k: "note", text: o.showIn === "USD" ? `Naira amounts are shown in dollars at ₦${num(rate, 2)} to $1, the rate of ${dMonthYear(o.to)}.` : `Dollar amounts are shown in naira at ₦${num(rate, 2)} to $1, the rate of ${dMonthYear(o.to)}.` }] : [];
  const sections = statements.length ? statements.map((x) => [...x, ...note]) : full ? [[...front, ...back, ...note]] : front.length ? [[...front, ...note], back] : [[...back, ...note]];
  const only = o.parts.length === 1 && o.parts[0] === "activity";
  return {
    report: o.report, title: only ? "Activity log" : reportOf(o.report, s.side).title, company: s.company.name,
    place: o.siteId ? siteName(o.siteId) : o.contractorId && statements.length ? owed[0]?.name ?? s.company.field : s.company.field, period: periodText(o.from, o.to), pages: paginate(sections),
  };
}
