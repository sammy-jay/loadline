import { APP_NAME } from "@/lib/app";
import ExcelJS from "exceljs";
import type { Block, Cell, Report } from "./report-model";
import { textOf } from "./report-model";

const FORMATS = { USD: '"$"#,##0.##', NGN: '[$₦]#,##0.##', number: "#,##0.##" };
const HEAD = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE8F1F8" } } as const;
function put(cell: ExcelJS.Cell, c: Cell) {
  if (typeof c === "string") { cell.value = c || null; return; }
  if (c.on) { cell.value = new Date(`${c.on}T00:00:00Z`); cell.numFmt = "d mmm yyyy"; }
  else if (c.n !== undefined) { cell.value = c.n; cell.numFmt = Number.isInteger(c.n) ? FORMATS[c.f ?? "number"].replace(".##", "") : c.f === "number" ? "#,##0.0##" : FORMATS[c.f ?? "number"].replace(".##", ".00"); }
  else cell.value = c.v || null;
  if (c.bold) cell.font = { bold: true };
}

/** One sheet for the summary and one for each table, with real numbers and dates. */
export async function reportXlsx(r: Report): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = APP_NAME; book.company = r.company;
  const blocks = r.pages.flat();
  const first = book.addWorksheet("Summary");
  first.columns = [{ width: 34 }, { width: 20 }];
  first.addRow([r.title]).font = { bold: true, size: 14 };
  first.addRow([`${r.place}, ${r.period}`]); first.addRow([r.company]); first.addRow([]);
  for (const b of blocks) {
    if (b.k === "lead" || b.k === "note") { first.addRow([b.text]); first.addRow([]); }
    if (b.k === "figures") { for (const f of b.items) { const row = first.addRow([f.label]); put(row.getCell(2), f.cell); row.getCell(2).alignment = { horizontal: "right" }; } first.addRow([]); }
    if (b.k === "bars") { first.addRow([b.title]).font = { bold: true }; for (const i of b.items) { const row = first.addRow([i.label, i.value]); row.getCell(2).numFmt = "#,##0"; } first.addRow([]); }
  }
  // A long table is split over sheets of paper but stays in one piece here.
  const tables: Extract<Block, { k: "table" }>[] = [];
  for (const b of blocks) if (b.k === "table") { const last = tables.at(-1); if (b.title.endsWith(", continued") && last) { last.rows = [...last.rows, ...b.rows]; last.total = b.total; } else tables.push({ ...b }); }
  const names = new Set<string>(["summary"]);
  for (const t of tables) {
    let name = t.title.replace(/[*?:\\/[\]]/g, " ").slice(0, 28), n = 2;
    while (names.has(name.toLowerCase())) name = `${t.title.slice(0, 25)} ${n++}`;
    names.add(name.toLowerCase());
    const ws = book.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
    const head = ws.addRow(t.cols.map((c) => c.h));
    head.eachCell((c, i) => { c.font = { bold: true }; c.fill = HEAD; c.alignment = { horizontal: t.cols[i - 1].r ? "right" : "left" }; });
    for (const row of t.rows) { const x = ws.addRow([]); row.forEach((c, i) => { put(x.getCell(i + 1), c); if (t.cols[i].r) x.getCell(i + 1).alignment = { horizontal: "right" }; }); }
    if (t.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: t.rows.length + 1, column: t.cols.length } };
    if (t.total) { const x = ws.addRow([]); t.total.forEach((c, i) => { put(x.getCell(i + 1), c); if (t.cols[i].r) x.getCell(i + 1).alignment = { horizontal: "right" }; }); x.font = { bold: true }; x.eachCell((c) => { c.border = { top: { style: "thin" } }; }); }
    if (!t.rows.length) ws.addRow([t.empty]);
    ws.columns.forEach((c, i) => { c.width = Math.min(48, Math.max(t.cols[i]?.h.length ?? 8, ...t.rows.map((x) => textOf(x[i] ?? "").length)) + 3); });
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}
