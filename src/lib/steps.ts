import type { Currency, ShareStep } from "@/db/schema";
import { dMonth, dMonthYear } from "./dates";
import { money } from "./format";
import { mark, withRate, type DayMark, type RateChange } from "./hire";

/** Written as the last day of a stretch that is still going on. */
export const OPEN_END = "2999-12-31";
type Said = Pick<ShareStep, "kind" | "from" | "to" | "dayRate" | "standbyRate">;
type HireTerms = { startOn: string; endOn: string; returnedOn: string | null; dayRate: number; standbyRate: number | null; rates: RateChange[]; marks: DayMark[] };

/** What a hire looks like once a step counts. The same for both sides, which is why their days and cost are always equal. */
export function applied(t: HireTerms, s: Said): Partial<HireTerms> {
  switch (s.kind) {
    case "start": return { startOn: s.from, endOn: s.to, dayRate: s.dayRate ?? t.dayRate, standbyRate: s.standbyRate };
    case "extend": return { endOn: s.from };
    case "offhire": return { returnedOn: s.from };
    case "rate": return { rates: withRate(t.rates, { from: s.from, dayRate: s.dayRate ?? t.dayRate, standbyRate: s.standbyRate }) };
    default: return { marks: mark(t.marks, s.from, s.to, s.kind) };
  }
}
const span = (s: Said) => (s.to === OPEN_END ? `from ${dMonth(s.from)} on` : s.from === s.to ? `on ${dMonth(s.from)}` : `from ${dMonth(s.from)} to ${dMonth(s.to)}`);
/** What a step says, in one line. */
export function stepText(s: Said, cur: Currency): string {
  switch (s.kind) {
    case "start": return `On hire from ${dMonthYear(s.from)}, planned until ${dMonth(s.to)}, at ${money(s.dayRate ?? 0, cur)} a day${s.standbyRate !== null ? ` and ${money(s.standbyRate, cur)} on standby` : ""}`;
    case "extend": return `Planned off-hire moves to ${dMonthYear(s.from)}`;
    case "offhire": return `Last day charged is ${dMonthYear(s.from)}`;
    case "rate": return `${money(s.dayRate ?? 0, cur)} a day from ${dMonth(s.from)}${s.standbyRate !== null ? `, ${money(s.standbyRate, cur)} on standby` : ""}`;
    case "working": return `Working ${span(s)}`;
    default: return `${s.kind === "standby" ? "On standby" : "Broken down"} ${span(s)}`;
  }
}
/** What it is about, for a title. */
export const STEP_NAMES: Record<ShareStep["kind"], string> = { start: "Start of the hire", extend: "New planned off-hire", standby: "Standby days", breakdown: "Breakdown days", working: "Working days", rate: "New rate", offhire: "Off-hire date" };
