"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Event, Kind } from "@/data/events";
import { Icon, type IconName } from "@/components/icons";
import { useRefs } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Head, KV, Pill, PopLink, Seg, useChoice } from "@/components/ui";
import { addDays, addMonths, dayNumber, daysBetween, dm, dMonth, monthName, monthShort, monthStart, wdm, weekday, weekdayShort, weekStart } from "@/lib/dates";
import { kilo, litres } from "@/lib/format";

type Ago = { site: string; litres: number; capacity: number; days: { on: string; opening: number; received: number; used: number; closing: number }[]; forecast: { on: string; litres: number }[] };
type Hire = { id: number; name: string; shortName: string; startOn: string; endOn: string };
const KINDS: [Kind, string, string][] = [["stock", "Stock in", "#0277bd"], ["boat", "Backload", "#0f4c75"], ["hire", "Hire", "#dfa21a"], ["late", "Late", "#b42318"], ["pay", "Payments", "#6b8191"], ["ago", "AGO in", "#2a8c7f"]];
const colour = (k: Kind) => ({ "--c": KINDS.find(([x]) => x === k)![2] }) as never;
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));

export function Calendar({ events, ago, units, routes, rentals }: { events: Event[]; ago: Ago | null; units: { on: string; n: number; gone: boolean }[] | null; routes: [number, string][]; rentals: Hire[] }) {
  const { today, company } = useRefs();
  const [view, setView] = useChoice<"month" | "week">("view", "month");
  const [asked, setDay] = useChoice<string>("on", today);
  const day = isDay(asked) ? asked : today;
  const [open, setOpen] = useState(asked !== today);
  // A second click on the open day closes it again.
  const pick = (d: string) => { setOpen(!(open && d === day)); setDay(d); };
  const [hidden, setHidden] = useState<Kind[]>([]);
  const shown = useMemo(() => events.filter((e) => !hidden.includes(e.kind)), [events, hidden]);
  const go = (n: number) => { if (view === "week") return setDay(addDays(weekStart(day), n * 7)); const m = addMonths(monthStart(day), n); setDay(m === monthStart(today) ? today : m); };
  const from = weekStart(day), to = addDays(from, 6);
  return <>
    <Top title="Calendar" />
    <section className="cal-bar">
      <button className="btn square" aria-label="Earlier" onClick={() => go(-1)}><Icon name="left" size={14} /></button><button className="btn square" aria-label="Later" onClick={() => go(1)}><Icon name="right" size={14} /></button>
      <h2 aria-live="polite">{view === "week" ? <><span className="wide-only">{dMonth(from)} to {dMonth(to)}</span><span className="pi">{dm(from)} to {dm(to)}</span></> : `${monthName(day)} ${day.slice(0, 4)}`}</h2><button className="btn" onClick={() => setDay(today)}>Today</button><span className="grow" />
      <span className="kinds">{KINDS.map(([k, label]) => <button key={k} aria-pressed={!hidden.includes(k)} style={colour(k)} onClick={() => setHidden(hidden.includes(k) ? hidden.filter((x) => x !== k) : [...hidden, k])}><i />{label}</button>)}</span>
      <Seg label="Show" value={view} onPick={setView} items={[["month", "Month"], ["week", "Week"]]} />
    </section>
    {view === "week" ? <Week from={from} today={today} events={shown} ago={ago} minimum={company.agoMinimum} routes={routes} rentals={rentals} hidden={hidden} />
      : <div className="split"><div className="main scroll"><Month day={open ? day : ""} at={day} month={day} today={today} events={shown} ago={ago} pick={pick} /></div>{open && <Panel className="wide-only" name={wdm(day)} onClose={() => setOpen(false)}><Day day={day} today={today} events={shown.filter((e) => e.on === day)} ago={ago} units={units} /></Panel>}</div>}
    {view === "month" && <div className="ph day-below" aria-live="polite"><Day day={day} today={today} events={shown.filter((e) => e.on === day)} ago={ago} units={units} /></div>}
    {view === "week" && <WeekList from={from} today={today} events={shown} ago={ago} />}
  </>;
}

function Month({ day, at, month, today, events, ago, pick }: { day: string; /** The day listed under the month on a phone. */ at: string; month: string; today: string; events: Event[]; ago: Ago | null; pick(d: string): void }) {
  const first = monthStart(month), last = addDays(addMonths(first, 1), -1);
  const weeks: string[][] = [];
  for (let w = weekStart(first); w <= last; w = addDays(w, 7)) weeks.push(Array.from({ length: 7 }, (_, n) => addDays(w, n)));
  const used = (d: string) => ago?.days.find((x) => x.on === d)?.used ?? 0;
  // Only this month's days count towards the weekly totals.
  const totals = weeks.map((w) => w.filter((d) => d >= first && d <= last).reduce((n, d) => n + used(d), 0)), most = Math.max(...totals) / 0.98;
  return (
    <div className="month">
      <div className="names">{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <span key={d}>{d}</span>)}<span>{ago ? "AGO used" : ""}</span></div>
      {weeks.map((w, n) => <div key={w[0]} className="week">
        {w.map((d) => { const own = events.filter((e) => e.on === d && !e.quiet), out = d < first || d > last, u = out ? 0 : used(d); return (
          <div key={d} className={`cell${out ? " out" : ""}${d === day ? " on" : ""}${d === at ? " at" : ""}${d === today ? " now" : ""}`} onClick={(e) => !(e.target as HTMLElement).closest("a") && pick(d)}>
            <div className="d"><button aria-label={wdm(d)} aria-pressed={d === day}>{dayNumber(d)}</button>{out && (d === w[0] || dayNumber(d) === 1) && <span className="s" style={{ marginLeft: 3, color: "#718797" }}>{monthShort(d)}</span>}<span className="grow" />{u > 0 && <span className="s">{kilo(u)} L</span>}</div>
            {own.slice(0, own.length > 4 ? 3 : 4).map((e) => <span key={e.key} style={colour(e.kind)} className={`chip ${e.kind === "stock" ? "" : e.kind}`} title={`${e.title}. ${e.sub}`}>{e.short}</span>)}
            {own.length > 4 && <span className="more">{own.length - 3} more</span>}
          </div>); })}
        <div className="wk">{ago && <><div className="b">{kilo(totals[n])} L</div><div className="bar thin" style={{ marginTop: 6 }}><div style={{ width: `${most > 0 ? Math.round((totals[n] / most) * 100) : 0}%` }} /></div></>}</div>
      </div>)}
    </div>
  );
}

function Day({ day, today, events, ago, units }: { day: string; today: string; events: Event[]; ago: Ago | null; units: { on: string; n: number; gone: boolean }[] | null }) {
  const month = monthStart(day), soFar = month === monthStart(today), d = ago?.days.find((x) => x.on === day), plan = ago?.forecast.find((x) => x.on === day);
  const list = [...events].sort((a, b) => (a.pill === "In" ? -1 : 0) - (b.pill === "In" ? -1 : 0) || (a.time ?? "99").localeCompare(b.time ?? "99") || a.order - b.order);
  const gap = daysBetween(today, day), inMonth = ago?.days.filter((x) => monthStart(x.on) === month) ?? [];
  return <>
    <section><div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><span style={{ fontSize: 24, fontWeight: 600, lineHeight: 1 }}>{dayNumber(day)}</span><b>{weekday(day)}{gap === 0 ? ", today" : gap === 1 ? ", tomorrow" : gap === -1 ? ", yesterday" : ""}</b></div></section>
    <section>
      {list.map((e) => <div key={e.key} className="ev" style={colour(e.kind)}><time>{e.time ?? (day === today ? "Today" : weekdayShort(day))}</time><i /><span><b>{e.href ? <Link href={e.href} className="quiet">{e.title}</Link> : e.title}</b><span className="s">{e.sub}</span></span>
        {e.pill ? <Pill tone={e.pill === "In" ? "green" : "yellow"}>{e.pill}</Pill> : e.pop && <PopLink m={e.pop[0]} id={e.pop[1] || undefined} to={e.pop[2]}>{e.act}</PopLink>}</div>)}
      {!list.length && <p className="m">Nothing on this day.</p>}
    </section>
    {ago && (d || plan) && <section>
      <Head title={`AGO at ${ago.site}`}><Link href="/ago">Open</Link></Head>
      {d ? <><KV k="Opening">{litres(d.opening)}</KV><KV k="Received">{litres(d.received)}</KV><KV k={day === today ? "Used so far" : "Used"}>{litres(d.used)}</KV><KV k={day === today ? "Left now" : "Left at the end"}>{litres(day === today ? ago.litres : d.closing)}</KV></> : <KV k="Forecast at the end">{litres(plan!.litres)}</KV>}
    </section>}
    {(units || ago) && <section>
      <Head title={soFar ? `${monthName(day)} so far` : `${monthName(day)} ${day.slice(0, 4)}`} />
      {units && <KV k="Units sent back">{units.filter((u) => u.gone && monthStart(u.on) === month).reduce((n, u) => n + u.n, 0)}</KV>}
      {ago && <><KV k="AGO used">{litres(inMonth.reduce((n, x) => n + x.used, 0))}</KV><KV k="AGO received">{litres(inMonth.reduce((n, x) => n + x.received, 0))}</KV></>}
    </section>}
  </>;
}

type Block = { key: string; from: number; span: number; tone: string; title: string; sub: string; href?: string };
function Week({ from, today, events, ago, minimum, routes, rentals, hidden }: { from: string; today: string; events: Event[]; ago: Ago | null; minimum: number; routes: [number, string][]; rentals: Hire[]; hidden: Kind[] }) {
  const days = Array.from({ length: 7 }, (_, n) => addDays(from, n)), to = days[6];
  const own = events.filter((e) => e.on >= from && e.on <= to);
  const one = (e: Event, title: string, sub: string): Block => ({ key: e.key, from: daysBetween(from, e.on), span: 1, tone: e.kind === "stock" ? "" : e.kind, title, sub, href: e.href });
  const late = rentals.filter((r) => r.endOn < today);
  const hire: Block[] = [
    // A hire that ends within a week of these days is worth seeing here.
    ...(hidden.includes("hire") ? [] : rentals.filter((r) => r.endOn >= today && r.endOn >= from && r.endOn <= addDays(to, 7) && r.startOn <= to).map((r) => { const a = Math.max(0, daysBetween(from, r.startOn)), b = Math.min(6, daysBetween(from, r.endOn)); return { key: `h${r.id}`, from: a, span: b - a + 1, tone: "hire", title: r.name, sub: `Ends ${wdm(r.endOn)}`, href: `/rentals?id=${r.id}` }; })),
    ...own.filter((e) => e.kind === "hire" && /returned$/.test(e.short)).map((e) => one(e, e.title, e.sub)),
    ...(late.length && today >= from && today <= to && !hidden.includes("late") ? [{ key: "late", from: daysBetween(from, today), span: 1, tone: "late", title: late.map((r, n) => (n ? r.shortName.toLowerCase() : r.shortName)).join(", "), sub: "Past off-hire", href: "/rentals?tab=late" }] : []),
  ];
  const lanes: [string, IconName, Block[]][] = [
    ["Backload", "ship", own.filter((e) => e.lane === "boat").map((e) => one(e, e.short, routes.find(([id]) => `b${id}` === e.key)?.[1] ?? ""))],
    ["Rentals", "timer", hire],
    ["Stock in", "box", own.filter((e) => e.lane === "stock").map((e) => one(e, e.short.length > 14 ? e.short : e.title.length < 20 ? e.title : e.short, e.sub.split(", ").pop() ?? ""))],
    ["Payments", "receipt", own.filter((e) => e.lane === "pay").map((e) => one(e, e.title, e.sub))],
  ];
  const left = (d: string) => (!ago ? null : d === today ? ago.litres : d < today ? ago.days.find((x) => x.on === d)?.closing ?? null : ago.forecast.find((x) => x.on === d)?.litres ?? null);
  return (
    <div className="scroll wide-only" style={{ flex: 1, display: "flex", flexDirection: "column" }}><div className="lanes">
      <div className="heads"><span />{days.map((d) => <div key={d} className={d === today ? "now" : undefined}><b>{dayNumber(d)}</b><span className="s">{weekdayShort(d)}{d === today ? ", today" : ""}</span></div>)}</div>
      {lanes.map(([name, icon, blocks]) => { const rows = stack(blocks), high = Math.max(1, ...rows); return (
        <div key={name} className="lane" style={{ flex: high < 5 ? [1, 1, 1.7, 2.3, 2.8][high] : high * 0.7, minHeight: 14 + high * 46 }}><span className="name"><span className="i"><Icon name={icon} /></span>{name}</span>
          <div className="bars">{blocks.map((b, n) => { const inside = <><b>{b.title}</b><span>{b.sub}</span></>, style = { gridColumn: `${b.from + 2} / span ${b.span}`, gridRow: rows[n] }; return b.href ? <Link key={b.key} href={b.href} className={`block ${b.tone}`} style={style}>{inside}</Link> : <div key={b.key} className={`block ${b.tone}`} style={style}>{inside}</div>; })}</div></div>); })}
      {ago && <div className="lefts"><span className="name" style={{ position: "absolute", left: 16, top: 14, display: "flex", gap: 8, alignItems: "center", fontWeight: 600 }}><span className="i"><Icon name="fuel" /></span>AGO left</span><span />
        {days.map((d) => { const n = left(d); return <div key={d}>{n !== null && <><b className={n < minimum ? "red" : undefined}>{kilo(n)} L</b><i className={`${n < minimum ? "red" : ""}${d > today ? " plan" : ""}`} style={{ height: Math.round((n / ago.capacity) * 80) }} /></>}</div>; })}</div>}
    </div></div>
  );
}
/** The week on a phone: one day after another. */
function WeekList({ from, today, events, ago }: { from: string; today: string; events: Event[]; ago: Ago | null }) {
  return <ol className="agenda week-list ph">{Array.from({ length: 7 }, (_, n) => addDays(from, n)).map((d) => {
    const own = events.filter((e) => e.on === d && !e.quiet), used = ago?.days.find((x) => x.on === d)?.used ?? 0;
    return <li key={d} className={d === today ? "now" : undefined}><b>{weekdayShort(d)} {dayNumber(d)}</b><div>
      {own.map((e) => <EventLine key={e.key} e={e} />)}
      {!own.length && <p className="m">Nothing planned</p>}
      {used > 0 && <p className="s">{litres(used)} of AGO used</p>}
    </div></li>; })}</ol>;
}
function EventLine({ e }: { e: Event }) {
  const inside = <><i style={{ background: "var(--c)" }} /><span className="grow min0">{e.title}<span className="s">{e.sub}</span></span>{e.pill && <Pill tone={e.pill === "In" ? "green" : "yellow"}>{e.pill}</Pill>}</>;
  return e.href ? <Link href={e.href} style={colour(e.kind)}>{inside}</Link> : <div className="agenda-line" style={colour(e.kind)}>{inside}</div>;
}
/** Puts each block on the first row where it does not touch another. */
function stack(blocks: Block[]) {
  const rows: Block[][] = [];
  return blocks.map((b) => { let n = rows.findIndex((r) => r.every((x) => x.from + x.span <= b.from || b.from + b.span <= x.from)); if (n < 0) n = rows.push([]) - 1; rows[n].push(b); return n + 1; });
}
