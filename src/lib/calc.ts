import { addDays, addMonths, daysBetween, dm, monthStart } from "./dates";

/** Both the first and the last day are charged. */
export const daysOnHire = (startOn: string, lastDay: string) => Math.max(0, daysBetween(startOn, lastDay) + 1);

export type RentalState =
  | { key: "returned"; label: "Returned"; tone: "grey"; over: 0; left: 0 }
  | { key: "late"; label: string; tone: "red"; over: number; left: 0 }
  | { key: "ending"; label: string; tone: "yellow"; over: 0; left: number }
  | { key: "hire"; label: "On hire"; tone: "green"; over: 0; left: number }
  | { key: "planned"; label: string; tone: "blue"; over: 0; left: number }
  | { key: "cancelled"; label: "Cancelled"; tone: "grey"; over: 0; left: 0 };

export function rentalState(r: { startOn: string; endOn: string; returnedOn: string | null; cancelledAt?: unknown }, today: string, warnDays: number): RentalState {
  if (r.cancelledAt) return { key: "cancelled", label: "Cancelled", tone: "grey", over: 0, left: 0 };
  if (r.returnedOn) return { key: "returned", label: "Returned", tone: "grey", over: 0, left: 0 };
  const left = daysBetween(today, r.endOn);
  if (r.startOn > today) return { key: "planned", label: `Starts ${dm(r.startOn)}`, tone: "blue", over: 0, left };
  if (left < 0) return { key: "late", label: `${-left} day${left === -1 ? "" : "s"} over`, tone: "red", over: -left, left: 0 };
  if (left <= warnDays) return { key: "ending", label: left === 0 ? "Ends today" : `${left} day${left === 1 ? "" : "s"} left`, tone: "yellow", over: 0, left };
  return { key: "hire", label: "On hire", tone: "green", over: 0, left };
}

/** Where the bars start and stop on the hire schedule, as percentages. */
export function schedule(rows: { startOn: string; endOn: string }[], today: string) {
  const starts = rows.map((r) => r.startOn).concat(today).sort();
  const ends = rows.map((r) => r.endOn).concat(today).sort();
  const oldest = addMonths(today, -9);
  const from = monthStart(starts[0]) < oldest ? oldest : monthStart(starts[0]);
  const newest = addMonths(today, 9);
  const last = addMonths(ends[ends.length - 1], 1);
  const to = last > newest ? newest : last;
  const span = daysBetween(from, to);
  const pct = (d: string) => Math.min(100, Math.max(0, (daysBetween(from, d) / span) * 100));
  const months: { on: string; left: number }[] = [];
  for (let m = from; m < to; m = addMonths(m, 1)) months.push({ on: m, left: pct(m) });
  return { months, now: pct(today), pct };
}

export type StockState = { key: "low" | "near" | "ok" | "repair" | "out"; label: string; tone: "red" | "yellow" | "green" };
export function stockState(s: { onHand: number; minimum: number; atRepair: number }): StockState {
  if (s.onHand === 0 && s.atRepair > 0) return { key: "repair", label: "At repair", tone: "yellow" };
  if (s.onHand < s.minimum) return { key: "low", label: "Low", tone: "red" };
  if (s.onHand === 0) return { key: "out", label: "Out", tone: "red" };
  if (s.minimum > 0 && s.onHand < s.minimum * 1.25) return { key: "near", label: "Near", tone: "yellow" };
  return { key: "ok", label: "In stock", tone: "green" };
}
/** The minimum sits 42% along the bar. */
export const stockBar = (onHand: number, minimum: number) => Math.min(100, Math.max(onHand > 0 ? 2 : 0, Math.round((onHand / minimum) * 42)));

export type DueState = { key: "settled" | "late" | "soon" | "later"; days: number };
export function dueState(balance: number, dueOn: string | null, today: string): DueState {
  if (balance <= 0 || !dueOn) return { key: "settled", days: 0 };
  const days = daysBetween(today, dueOn);
  if (days < 0) return { key: "late", days: -days };
  return { key: days <= 7 ? "soon" : "later", days };
}

/** Average of the last seven full days. */
export function averageUse(days: { on: string; used: number }[], today: string) {
  const full = days.filter((d) => d.on < today).sort((a, b) => (a.on < b.on ? 1 : -1)).slice(0, 7);
  return full.length ? full.reduce((s, d) => s + d.used, 0) / full.length : 0;
}
/** Litres left at the end of each coming day, starting tomorrow. `dayGone` is how much of today has passed, 0 to 1. */
export function agoForecast(litres: number, average: number, today: string, dayGone: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    on: addDays(today, i + 1),
    litres: Math.max(0, litres - average * (1 - dayGone) - average * (i + 1)),
  }));
}
export function reachesMinimum(litres: number, average: number, minimum: number, today: string, dayGone: number) {
  if (litres < minimum) return today;
  if (average <= 0) return null;
  return agoForecast(litres, average, today, dayGone, 60).find((d) => d.litres < minimum)?.on ?? null;
}

/** The last stretch is berthing, so the bar only fills once the load is received. */
export function voyage(departedAt: Date, dueAt: Date, now: Date) {
  const BERTHING = 52 * 60000;
  const whole = dueAt.getTime() - departedAt.getTime() + BERTHING;
  return Math.min(0.97, Math.max(0.03, (now.getTime() - departedAt.getTime()) / whole));
}

/** Small spelling mistakes, such as "Onne yrd". */
export function closest(word: string, options: string[]): string | null {
  const w = word.trim().toLowerCase();
  let best: string | null = null, score = Infinity;
  for (const o of options) {
    const d = distance(w, o.toLowerCase());
    if (d < score) [best, score] = [o, d];
  }
  return best && score <= Math.max(1, Math.floor(best.length / 4)) ? best : null;
}
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
