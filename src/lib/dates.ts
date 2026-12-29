/** Dates are kept as YYYY-MM-DD. Times are shown in the field's own time zone. */
export const TIME_ZONE = "Africa/Lagos";
const OFFSET = "+01:00";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const utc = (d: string) => new Date(d + "T00:00:00Z");
export const addDays = (d: string, n: number) => new Date(utc(d).getTime() + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 86400000);
export const monthStart = (d: string) => d.slice(0, 8) + "01";
export function addMonths(d: string, n: number) {
  const x = utc(monthStart(d));
  x.setUTCMonth(x.getUTCMonth() + n);
  return x.toISOString().slice(0, 10);
}
/** Monday of the week. */
export const weekStart = (d: string) => addDays(d, -((utc(d).getUTCDay() + 6) % 7));

const p = (d: string) => ({ y: +d.slice(0, 4), m: +d.slice(5, 7) - 1, n: +d.slice(8, 10), w: utc(d).getUTCDay() });
export const dayNumber = (d: string) => p(d).n;
export const monthName = (d: string) => MONTHS[p(d).m];
export const monthShort = (d: string) => MONTHS[p(d).m].slice(0, 3);
export const weekday = (d: string) => DAYS[p(d).w];
export const weekdayShort = (d: string) => DAYS[p(d).w].slice(0, 3);
/** 20 Dec */
export const dm = (d: string) => `${p(d).n} ${monthShort(d)}`;
/** 20 December */
export const dMonth = (d: string) => `${p(d).n} ${monthName(d)}`;
/** Sun 27 Dec */
export const wdm = (d: string) => `${weekdayShort(d)} ${dm(d)}`;
/** 20 December 2026 */
export const dMonthYear = (d: string) => `${dMonth(d)} ${p(d).y}`;
/** 3 Mar 2027 */
export const dmy = (d: string) => `${dm(d)} ${p(d).y}`;

/** Splits a moment into the local date and time. */
export function local(at: Date | string) {
  const t = new Date(new Date(at).getTime() + 3600000).toISOString();
  return { date: t.slice(0, 10), time: t.slice(11, 16) };
}
export const moment = (date: string, time = "00:00") => new Date(`${date}T${time}:00${OFFSET}`);

/** "Today, 09:32" or "Sun 27 Dec, 14:26" */
export function when(at: Date | string, today: string) {
  const l = local(at);
  return `${l.date === today ? "Today" : wdm(l.date)}, ${l.time}`;
}
/** "Today", or the short date. */
export const dayOrToday = (d: string, today: string) => (d === today ? "Today" : wdm(d));

/** Reads what people type: 7 December 2026, 7 Dec 2026, 7/12/2026 or 2026-12-07. */
export function parseDate(input: string, order: "dmy" | "mdy" | "ymd" = "dmy"): string | null {
  const s = input.trim();
  if (!s) return null;
  let y: number, m: number, n: number;
  let hit = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:T.*)?$/);
  if (hit) [y, m, n] = [+hit[1], +hit[2], +hit[3]];
  else if ((hit = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/))) {
    const [a, b] = [+hit[1], +hit[2]];
    y = +hit[3] < 100 ? 2000 + +hit[3] : +hit[3];
    [m, n] = order === "mdy" ? [a, b] : [b, a];
  } else if ((hit = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\.?,?\s+(\d{4})$/))) {
    n = +hit[1]; y = +hit[3];
    const word = hit[2].toLowerCase();
    m = MONTHS.findIndex((x) => x.toLowerCase().startsWith(word)) + 1;
  } else return null;
  if (m < 1 || m > 12 || n < 1 || n > 31) return null;
  const d = `${y}-${String(m).padStart(2, "0")}-${String(n).padStart(2, "0")}`;
  return utc(d).getUTCDate() === n ? d : null;
}
