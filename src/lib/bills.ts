import type { Currency, InvoiceLine, Tax } from "@/db/schema";
import { addDays, daysBetween, dm } from "./dates";
import { money, plural } from "./format";
import { chargedTo, gaps, hireCost, overlaps, type Range, type Terms } from "./hire";

/* What can be billed, and whether a bill is right. Worked out here and nowhere else. */
type Inv = { id: number; status: string; number: string | null; period: string; lines: InvoiceLine[] };
type Hire = Terms & { id: number; code: string; name: string };
/** Drafts count too, so the same day cannot land on two of them. Only cancelled invoices let go of their lines. */
const live = <T extends Inv>(all: T[]) => all.filter((i) => i.status !== "void");

export type OpenDays = Range & { days: number; cost: number };
/** Days of a hire that are on no invoice yet, up to a day, with what they come to. */
export function openDays(r: Hire, invoices: Inv[], today: string, to = today): OpenDays[] {
  const last = chargedTo(r, today), end = to < last ? to : last;
  const taken = live(invoices).flatMap((i) => i.lines.filter((l) => l.kind === "hire" && l.rentalId === r.id && l.from && l.to).map((l) => ({ from: l.from!, to: l.to! })));
  if (r.cancelledAt) return [];
  return gaps({ from: r.startOn, to: end }, taken).map((g) => { const c = hireCost(r, today, g.from, g.to); return { ...g, days: c.days, cost: c.cost }; }).filter((g) => g.days > 0);
}
export const ticketAmount = (t: { hours: number; hourRate: number; extra: number }) => Math.round(t.hours * t.hourRate) + t.extra;
export const isBilled = (ticketId: number, invoices: Inv[]) => live(invoices).some((i) => i.lines.some((l) => l.ticketId === ticketId));

/** Each tax on the amount before tax, in whole cents or kobo. */
export function addTaxes(net: number, taxes: Tax[]) {
  const list = taxes.map((t) => ({ name: t.name, pct: t.pct, amount: Math.round((net * t.pct) / 100) }));
  return { net, taxes: list, total: net + list.reduce((n, t) => n + t.amount, 0) };
}

export type Finding = { kind: "days" | "rate" | "twice" | "hire"; line: number; text: string; /** How much too much. */ amount: number };
/** Compares a bill with the hires it is for and with earlier bills. Every difference comes with the exact amount. */
export function checkBill(inv: Inv, hires: Hire[], others: Inv[], currency: Currency, today: string): Finding[] {
  const out: Finding[] = [], earlier = live(others).filter((o) => o.id !== inv.id && o.status !== "draft");
  const same = inv.number && earlier.find((o) => o.number?.trim().toLowerCase() === inv.number!.trim().toLowerCase());
  if (same) out.push({ kind: "twice", line: -1, text: `Another bill from them has the same number, ${inv.number}`, amount: 0 });
  inv.lines.forEach((l, n) => {
    if (l.kind !== "hire" || !l.from || !l.to) return;
    const r = hires.find((h) => h.id === l.rentalId);
    if (!r) { out.push({ kind: "hire", line: n, text: `${l.text} is not one of your hires`, amount: l.amount }); return; }
    // A day someone already billed is not owed a second time, whatever it costs.
    const before = earlier.flatMap((o) => o.lines.filter((x) => x.kind === "hire" && x.rentalId === r.id && x.from && x.to && overlaps({ from: x.from, to: x.to }, { from: l.from!, to: l.to! })).map((x) => ({ from: x.from!, to: x.to!, on: o.number ?? o.period })));
    const clear = gaps({ from: l.from, to: l.to }, before).reduce((n, g) => { const c = hireCost(r, today, g.from, g.to); return { days: n.days + c.days, cost: n.cost + c.cost }; }, { days: 0, cost: 0 });
    const all = hireCost(r, today, l.from, l.to), twice = all.days - clear.days, billed = l.days ?? daysBetween(l.from, l.to) + 1, each = all.days ? Math.round(all.cost / all.days) : r.dayRate;
    let left = l.amount;
    if (twice > 0) { const a = all.cost - clear.cost; out.push({ kind: "twice", line: n, text: `${plural(twice, "day")} of ${r.code} ${twice === 1 ? "is" : "are"} already on ${before[0].on}`, amount: a }); left -= a; }
    if (billed > all.days) {
      const extra = billed - all.days, last = chargedTo(r, today), why = r.returnedOn && l.to > last ? `. The hire ended on ${dm(r.returnedOn)}` : l.to > today ? ". Some of them are still to come" : "";
      const a = Math.min(left, extra * (billed ? Math.round(l.amount / billed) : each));
      out.push({ kind: "days", line: n, text: `${plural(extra, "day")} too many on ${r.code}: ${billed} billed, ${all.days} agreed${why}`, amount: a }); left -= a;
    }
    if (left > clear.cost) out.push({ kind: "rate", line: n, text: `The rate on ${r.code} is higher than agreed: ${money(left, currency)} billed for ${plural(clear.days, "day")} that come to ${money(clear.cost, currency)}`, amount: left - clear.cost });
  });
  return out;
}
export const tooMuch = (f: Finding[], amount: number) => Math.min(amount, f.reduce((n, x) => n + x.amount, 0));
/** "2 Dec to 28 Dec" */
export const rangeText = (r: Range) => (r.from === r.to ? dm(r.from) : `${dm(r.from)} to ${dm(r.to)}`);
export const nextDay = (d: string) => addDays(d, 1);
