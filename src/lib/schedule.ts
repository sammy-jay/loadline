import { addDays, addMonths, local, moment, weekStart } from "./dates";

export type Every = "monday" | "day" | "month";
export const EVERY: Record<Every, string> = { monday: "Every Monday", day: "Every day", month: "First day of the month" };

/** The next time a report goes out, strictly after `from`. */
export function nextRun(every: Every, time: string, from: Date): Date {
  const on = local(from).date;
  const options = every === "day" ? [on, addDays(on, 1)] : every === "monday" ? [weekStart(on), addDays(weekStart(on), 7)] : [addMonths(on, 0), addMonths(on, 1)];
  return options.map((d) => moment(d, time)).find((d) => d > from)!;
}
