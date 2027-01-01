import { addDays, daysBetween } from "./dates";

/** The only place where days on hire and their cost are worked out. Money is in whole cents or kobo, days are text such as "2026-12-28". */
export type DayType = "working" | "standby" | "breakdown";
/** A stretch of days, both ends included, that was not a normal working day. */
export type DayMark = { from: string; to: string; type: "standby" | "breakdown" };
/** From this day on the rate is different. Days before it keep their old rate. */
export type RateChange = { from: string; dayRate: number; standbyRate: number | null };
export type Terms = {
  startOn: string; endOn: string; returnedOn: string | null; dayRate: number;
  /** Per day on site without working. Empty: the normal day rate. */
  standbyRate?: number | null;
  rates?: RateChange[]; marks?: DayMark[];
  /** Is the last day charged too? Usually yes. */
  countLast?: boolean | null;
  /** How much of the day rate a breakdown day costs, in percent. Usually nothing. */
  breakdownPct?: number | null;
  /** It never went ahead, so it costs nothing. */
  cancelledAt?: unknown;
};
export type Count = { days: number; working: number; standby: number; breakdown: number; cost: number };
const NONE: Count = { days: 0, working: 0, standby: 0, breakdown: 0, cost: 0 };
const plus = (a: Count, b: Count): Count => ({ days: a.days + b.days, working: a.working + b.working, standby: a.standby + b.standby, breakdown: a.breakdown + b.breakdown, cost: a.cost + b.cost });
const less = (a: string, b: string) => (a < b ? a : b), more = (a: string, b: string) => (a > b ? a : b);

/** What a day costs, by the rate and the kind of day it was. */
export function dayOf(t: Terms, on: string): { type: DayType; rate: number } {
  let dayRate = t.dayRate, standby = t.standbyRate ?? null, from = "";
  for (const r of t.rates ?? []) if (r.from <= on && r.from >= from) { dayRate = r.dayRate; standby = r.standbyRate; from = r.from; }
  const type = (t.marks ?? []).findLast((m) => m.from <= on && on <= m.to)?.type ?? "working";
  return { type, rate: type === "working" ? dayRate : type === "standby" ? standby ?? dayRate : Math.round((dayRate * (t.breakdownPct ?? 0)) / 100) };
}
/** Adds up every day from `from` to `to`, both included, whatever the hire's own dates are. */
function count(t: Terms, from: string, to: string): Count {
  if (to < from || t.cancelledAt) return NONE;
  // Days between two changes are all alike, so they are counted in one go.
  const cuts = new Set([from]), cut = (d: string) => { if (d > from && d <= to) cuts.add(d); };
  for (const r of t.rates ?? []) cut(r.from);
  for (const m of t.marks ?? []) { cut(m.from); cut(addDays(m.to, 1)); }
  const starts = [...cuts].sort();
  return starts.map((a, n) => {
    const days = daysBetween(a, starts[n + 1] ?? addDays(to, 1)), { type, rate } = dayOf(t, a);
    return { ...NONE, days, [type]: days, cost: days * rate };
  }).reduce(plus, NONE);
}
/** The last day that is charged when a hire ends on `on`. */
const lastOf = (t: Terms, on: string) => (t.countLast === false ? addDays(on, -1) : on);
/** The last day charged so far: the day it came back, or today while it is still out. */
export const chargedTo = (t: Terms, today: string) => (t.returnedOn && t.returnedOn <= today ? lastOf(t, t.returnedOn) : today);

/** What was charged between two days. Leave them out for the whole hire up to today. */
export const hireCost = (t: Terms, today: string, from = t.startOn, to = today): Count => count(t, more(from, t.startOn), less(to, chargedTo(t, today)));
/** What the hire comes to when it ends on a day, as planned or as proposed. Later days count as normal ones unless marked. */
export const costUntil = (t: Terms, endOn: string): Count => count(t, t.startOn, lastOf(t, endOn));
/** The days after the planned off-hire, and what they cost. */
export const lateCost = (t: Terms, today: string): Count => count(t, addDays(more(t.endOn, addDays(t.startOn, -1)), 1), chargedTo(t, today));

/** How long it has been on standby without a break, up to today. Zero when it is working. */
export function standbyRun(t: Terms, today: string) {
  const last = chargedTo(t, today);
  let n = 0;
  while (n < 400 && addDays(last, -n) >= t.startOn && dayOf(t, addDays(last, -n)).type === "standby") n++;
  return n;
}

/** Puts a new stretch over the days it covers. Earlier marks keep the days around it. "working" clears them. */
export function mark(marks: DayMark[], from: string, to: string, type: DayType): DayMark[] {
  const left = marks.flatMap((m): DayMark[] => (m.to < from || m.from > to ? [m] : [...(m.from < from ? [{ ...m, to: addDays(from, -1) }] : []), ...(m.to > to ? [{ ...m, from: addDays(to, 1) }] : [])]));
  const all = (type === "working" ? left : [...left, { from, to, type }]).sort((a, b) => a.from.localeCompare(b.from));
  // Two of the same kind side by side become one.
  return all.reduce<DayMark[]>((out, m) => { const last = out.at(-1); if (last && last.type === m.type && addDays(last.to, 1) === m.from) out[out.length - 1] = { ...last, to: m.to }; else out.push(m); return out; }, []);
}
/** A rate that starts on a day. Another change on the same day is replaced. */
export const withRate = (rates: RateChange[], r: RateChange) => [...rates.filter((x) => x.from !== r.from), r].sort((a, b) => a.from.localeCompare(b.from));
/** What a day costs now, and what it costs on standby. */
export function ratesNow(t: Terms, today: string) {
  const r = (t.rates ?? []).findLast((x) => x.from <= today);
  return { dayRate: r?.dayRate ?? t.dayRate, standbyRate: r ? r.standbyRate : t.standbyRate ?? null };
}

export type Range = { from: string; to: string };
/** The parts of a hire that are in none of the given stretches. Used to find days nobody billed. */
export function gaps(whole: Range, taken: Range[]): Range[] {
  if (whole.to < whole.from) return [];
  let free: Range[] = [whole];
  for (const t of taken) free = free.flatMap((f) => (t.to < f.from || t.from > f.to ? [f] : [...(t.from > f.from ? [{ from: f.from, to: addDays(t.from, -1) }] : []), ...(t.to < f.to ? [{ from: addDays(t.to, 1), to: f.to }] : [])]));
  return free.sort((a, b) => a.from.localeCompare(b.from));
}
export const overlaps = (a: Range, b: Range) => a.from <= b.to && b.from <= a.to;
