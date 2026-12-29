import ExcelJS from "exceljs";

export const MOST_ROWS = 5000;
export type SheetData = { sheet: string; sheets: string[]; columns: string[]; rows: string[][] };
export class Unreadable extends Error {}

const text = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return text(v.result as ExcelJS.CellValue);
    if ("text" in v) return text(v.text as ExcelJS.CellValue);
    return "";
  }
  return typeof v === "number" ? String(+v.toFixed(6)) : String(v);
};

/** Reads comma, semicolon or tab separated text, with quotes. */
export function readCsv(raw: string): string[][] {
  const s = raw.replace(/^\ufeff/, ""), first = s.slice(0, s.search(/\r?\n|$/));
  const by = [",", ";", "\t"].map((c) => [c, first.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [[]];
  let cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === by) { rows.at(-1)!.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; rows.at(-1)!.push(cell); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows.at(-1)!.push(cell);
  return rows;
}

function shape(sheet: string, sheets: string[], raw: string[][]): SheetData {
  const all = raw.map((r) => r.map((c) => c.trim().slice(0, 300)));
  // The headings are the first row with at least two filled cells.
  const top = all.findIndex((r) => r.filter(Boolean).length >= 2);
  if (top < 0) throw new Unreadable(sheets.length > 1 ? `The sheet "${sheet}" is empty` : "There are no rows in this file");
  const width = Math.max(...all.slice(top).map((r) => r.findLastIndex(Boolean) + 1));
  if (width > 60) throw new Unreadable("This sheet has more than 60 columns");
  const columns = Array.from({ length: width }, (_, n) => all[top][n] || `Column ${n + 1}`);
  const rows = all.slice(top + 1).map((r) => Array.from({ length: width }, (_, n) => r[n] ?? ""));
  while (rows.length && !rows.at(-1)!.some(Boolean)) rows.pop();
  if (!rows.length) throw new Unreadable("There are headings but no rows under them");
  if (rows.length > MOST_ROWS) throw new Unreadable(`This sheet has ${rows.length.toLocaleString("en-US")} rows. Split it into files of up to 5,000.`);
  return { sheet, sheets, columns, rows };
}

export async function readSheet(name: string, data: Uint8Array, wanted?: string): Promise<SheetData> {
  if (/\.csv$/i.test(name)) return shape("CSV", ["CSV"], readCsv(new TextDecoder().decode(data)));
  if (/\.xls$/i.test(name)) throw new Unreadable("This is an old Excel file. Save it as .xlsx and try again.");
  const book = new ExcelJS.Workbook();
  try { await book.xlsx.load(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer); } catch { throw new Unreadable("Excel could not have made this file. Save it again and retry."); }
  const filled = book.worksheets.filter((w) => w.state === "visible" && w.actualRowCount > 0);
  const ws = filled.find((w) => w.name === wanted) ?? filled[0];
  if (!ws) throw new Unreadable("There are no rows in this file");
  if (ws.rowCount > MOST_ROWS * 4) throw new Unreadable("This sheet is too long. Split it into files of up to 5,000 rows.");
  const raw: string[][] = [];
  for (let n = 1; n <= ws.rowCount; n++) { const row = ws.getRow(n), out: string[] = []; for (let c = 1; c <= Math.min(61, ws.columnCount); c++) out.push(text(row.getCell(c).value)); raw.push(out); }
  return shape(ws.name, filled.map((w) => w.name), raw);
}

/** A plain table as an Excel file, with bold headings. */
export async function plainXlsx(sheet: string, columns: string[], rows: (string | number)[][], notes?: [string, string][]): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  const ws = book.addWorksheet(sheet, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(columns).font = { bold: true };
  rows.forEach((r) => ws.addRow(r));
  ws.columns.forEach((c, i) => { c.width = Math.min(50, Math.max(columns[i].length, ...rows.map((r) => String(r[i] ?? "").length)) + 3); });
  if (notes) { const help = book.addWorksheet("How to fill it in"); help.addRow(["Column", "What to type"]).font = { bold: true }; notes.forEach((n) => help.addRow(n)); help.columns = [{ width: 24 }, { width: 70 }]; }
  return Buffer.from(await book.xlsx.writeBuffer());
}
