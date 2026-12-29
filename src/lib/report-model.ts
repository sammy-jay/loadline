import type { Currency, ReportKey } from "@/db/schema";

/** What is shown, and the plain number or date behind it for Excel. */
export type Cell = string | { v: string; n?: number; f?: Currency | "number"; on?: string; bold?: boolean };
export type Col = { h: string; w: number; r?: boolean };
export type Table = { k: "table"; title: string; cols: Col[]; rows: Cell[][]; total?: Cell[]; empty: string; dense?: boolean };
export type Block =
  | { k: "lead"; text: string }
  | { k: "figures"; items: { label: string; cell: Cell }[] }
  | { k: "bars"; title: string; items: { label: string; shown: string; value: number }[] }
  | Table
  | { k: "note"; text: string };
export type Report = { report: ReportKey; title: string; place: string; period: string; company: string; pages: Block[][] };

export const textOf = (c: Cell) => (typeof c === "string" ? c : c.v);

/** Every size is in pixels on a sheet 720 wide with the shape of A4. The preview and the PDF both use it. */
export const SHEET = { width: 720, height: 1018, pad: 38, gap: 22, head: 52 };
export const tableSizes = (dense?: boolean) => (dense ? { title: 20, head: 24, row: 20, gap: 16 } : { title: 22, head: 28, row: 44, gap: SHEET.gap });

function height(b: Block): number {
  if (b.k === "lead") return 17 * Math.ceil(b.text.length / 96);
  if (b.k === "figures") return Math.ceil(b.items.length / 5) * 46 - 8;
  if (b.k === "bars") return 142;
  if (b.k === "note") return 16 * Math.ceil(b.text.length / 120);
  const t = tableSizes(b.dense);
  return b.rows.length ? t.title + t.head + t.row * (b.rows.length + (b.total ? 1 : 0)) : t.title + 18;
}
/** Splits each section over as many sheets as it needs. A new section always starts a new sheet. */
export function paginate(sections: Block[][]): Block[][] {
  const room = SHEET.height - SHEET.pad * 2 - SHEET.head;
  const pages: Block[][] = [];
  for (const section of sections.filter((s) => s.length)) {
    let page: Block[] = [], used = 0;
    const next = () => { if (page.length) pages.push(page); page = []; used = 0; };
    for (const block of section) {
      let b = block;
      for (;;) {
        const gap = b.k === "table" ? tableSizes(b.dense).gap : SHEET.gap;
        if (used + gap + height(b) <= room) { page.push(b); used += gap + height(b); break; }
        if (b.k !== "table" || !b.rows.length) { if (!page.length) { page.push(b); break; } next(); continue; }
        const t = tableSizes(b.dense), fit = Math.floor((room - used - gap - t.title - t.head) / t.row);
        // A heading with only a row or two under it moves to the next sheet.
        if (fit < Math.min(4, b.rows.length)) { if (page.length) { next(); continue; } }
        const take = Math.max(1, Math.min(fit, b.rows.length - 1));
        page.push({ ...b, rows: b.rows.slice(0, take), total: undefined });
        b = { ...b, title: b.title.endsWith(", continued") ? b.title : `${b.title}, continued`, rows: b.rows.slice(take) };
        next();
      }
    }
    next();
  }
  return pages.length ? pages : [[{ k: "note", text: "Pick at least one part to include." }]];
}
