import { APP_NAME } from "@/lib/app";
import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { Refuse } from "@/actions/engine";
import { getAgo, getAgoServices, getAgoUses } from "@/data/tables";
import { today } from "@/lib/clock";
import { addDays, addMonths, monthName } from "@/lib/dates";
import { fileHeaders, XLSX } from "@/lib/download";
import { withSession } from "@/lib/http";
import { can } from "@/lib/roles";

/** The daily sheet of one month as an Excel file, with working totals. */
export const GET = (req: Request) => withSession(req, async (s) => {
  if (!can(s.user.role, "AGO tracker", "View")) throw new Refuse("Your role cannot see the AGO tracker", 403);
  const q = new URL(req.url).searchParams, month = q.get("month") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Refuse("Pick a month");
  const [ago, all, uses] = await Promise.all([getAgo(s.company.id, s.company.agoMinimum), getAgoServices(s.company.id), getAgoUses(s.company.id)]);
  const a = ago.find((x) => x.site.id === Number(q.get("site")));
  if (!a) throw new Refuse("This site was not found", 404);
  const from = `${month}-01`, last = addDays(addMonths(from, 1), -1), to = last < today() ? last : today();
  const own = uses.filter((u) => u.siteId === a.site.id && u.on >= from && u.on <= to), day = new Map(a.days.map((d) => [d.on, d]));
  const services = all.filter((x) => !x.hidden || own.some((u) => u.serviceId === x.id));
  const cell = new Map(own.map((u) => [`${u.on}:${u.serviceId}`, u]));
  const rest = (d: string) => (day.get(d)?.used ?? 0) - services.reduce((n, x) => n + (cell.get(`${d}:${x.id}`)?.litres ?? 0), 0);
  const dates: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) dates.push(d);
  const loose = dates.some((d) => rest(d) > 0.5);

  const book = new ExcelJS.Workbook();
  book.creator = APP_NAME; book.company = s.company.name;
  const ws = book.addWorksheet(`${monthName(from)} ${month.slice(0, 4)}`, { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  const heads = ["Day", ...services.map((x) => x.name), ...(loose ? ["Not split"] : []), "Total", "Left in tanks"], total = heads.length - 1, letter = (n: number) => ws.getColumn(n).letter;
  ws.addRow(heads).eachCell((c, n) => { c.font = { bold: true }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F1F8" } }; c.alignment = { horizontal: n === 1 ? "left" : "right" }; });
  for (const d of dates) {
    const n = ws.rowCount + 1, use = services.map((x) => cell.get(`${d}:${x.id}`)), used = day.get(d)?.used ?? 0;
    ws.addRow([new Date(`${d}T00:00:00Z`), ...use.map((u) => u?.litres ?? null), ...(loose ? [rest(d) > 0.5 ? rest(d) : null] : []), { formula: `SUM(B${n}:${letter(total - 1)}${n})`, result: used }, day.get(d)?.closing ?? null]);
    use.forEach((u, i) => { if (u?.note) ws.getCell(n, i + 2).note = u.note; });
  }
  // Today is not over yet, so the average leaves it out, as the page does.
  const spent = (d: string) => (day.get(d)?.used ?? 0) > 0, past = dates.filter((d) => d < today()), mean = past.some(spent) ? past : dates;
  const end = ws.rowCount, stop = mean.length + 1, days = mean.filter(spent).length;
  for (const [name, fn] of [["Total", "SUM"], ["Average", "AVERAGE"]]) {
    const row = ws.addRow([name]);
    for (let n = 2; n <= total; n++) {
      const of = (d: string) => (n === total ? day.get(d)?.used ?? 0 : loose && n === total - 1 ? Math.max(0, rest(d)) : cell.get(`${d}:${services[n - 2].id}`)?.litres ?? 0), sum = (list: string[]) => list.reduce((x, d) => x + of(d), 0), col = letter(n), all = letter(total);
      row.getCell(n).value = fn === "SUM" ? { formula: `SUM(${col}2:${col}${end})`, result: sum(dates) } : { formula: `IFERROR(SUM(${col}2:${col}${stop})/COUNTIF(${all}2:${all}${stop},">0"),0)`, result: days ? sum(mean) / days : 0 };
    }
    row.font = { bold: true };
    if (fn === "SUM") row.eachCell((c) => { c.border = { top: { style: "thin" } }; });
  }
  ws.getColumn(1).numFmt = "ddd d mmm yyyy";
  for (let n = 1; n <= heads.length; n++) { const c = ws.getColumn(n); c.width = n === 1 ? 18 : Math.max(12, heads[n - 1].length + 3); if (n > 1) c.numFmt = "#,##0"; }
  return new NextResponse(new Uint8Array(await book.xlsx.writeBuffer() as ArrayBuffer), { headers: fileHeaders(`AGO ${a.site.name} ${monthName(from)} ${month.slice(0, 4)}.xlsx`, XLSX) });
});
