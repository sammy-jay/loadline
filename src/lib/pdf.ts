import { APP_NAME } from "@/lib/app";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Currency } from "@/db/schema";
import { dMonthYear, local } from "./dates";
import { money, plural } from "./format";
import { SHEET, tableSizes, textOf, type Cell, type Report, type Table } from "./report-model";

const PAGE = { w: 595.28, h: 841.89 };
type Weight = 400 | 500 | 600;
const FILES: Record<Weight, string> = { 400: "Figtree-Regular.ttf", 500: "Figtree-Medium.ttf", 600: "Figtree-SemiBold.ttf" };
const hex = (c: string) => rgb(parseInt(c.slice(1, 3), 16) / 255, parseInt(c.slice(3, 5), 16) / 255, parseInt(c.slice(5, 7), 16) / 255);
const INK = "#0c2437", MUTED = "#526778", LINE = "#dde7ef", BLUE = "#0277bd";

/** Draws in the same pixels as the preview on screen, measured from the top left. */
async function board(title: string, author: string, width: number) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(title); doc.setAuthor(author); doc.setCreator(APP_NAME); doc.setLanguage("en");
  const load = (f: string) => readFile(path.join(process.cwd(), "assets", "fonts", f)).then((b) => doc.embedFont(b, { subset: true }));
  const fonts = {} as Record<Weight, { main: PDFFont; naira: PDFFont }>;
  for (const w of [400, 500, 600] as Weight[]) fonts[w] = { main: await load(FILES[w]), naira: await load(`Naira-${w}.ttf`) };
  const k = PAGE.w / width;
  let page!: PDFPage;
  // Figtree has no naira sign, so that one character comes from Inter.
  const runs = (s: string, w: Weight) => s.split(/(₦+)/).filter(Boolean).map((t) => ({ t, font: t[0] === "₦" ? fonts[w].naira : fonts[w].main }));
  const measure = (s: string, size: number, w: Weight) => runs(s, w).reduce((n, r) => n + r.font.widthOfTextAtSize(r.t, size), 0);
  const known = new Set(fonts[400].main.getCharacterSet());
  const clean = (s: string) => [...s.replace(/\s+/g, " ")].map((c) => (c === "₦" || known.has(c.codePointAt(0)!) ? c : "?")).join("");
  const clip = (s: string, size: number, w: Weight, room: number) => {
    if (measure(s, size, w) <= room) return s;
    let x = s;
    while (x && measure(`${x}...`, size, w) > room) x = x.slice(0, -1);
    return `${x.trimEnd()}...`;
  };
  return {
    doc, measure,
    sheet() { page = doc.addPage([PAGE.w, PAGE.h]); },
    /** y is the middle of the line of text. */
    text(s: string, x: number, y: number, o: { size?: number; weight?: Weight; color?: string; right?: boolean; center?: boolean; room?: number } = {}) {
      const size = o.size ?? 12, w = o.weight ?? 400;
      let t = clean(s);
      if (o.room) t = clip(t, size, w, o.room);
      const wide = measure(t, size, w);
      let at = o.right ? x - wide : o.center ? x - wide / 2 : x;
      for (const r of runs(t, w)) { page.drawText(r.t, { x: at * k, y: PAGE.h - (y + size * 0.35) * k, size: size * k, font: r.font, color: hex(o.color ?? INK) }); at += r.font.widthOfTextAtSize(r.t, size); }
    },
    wrap(s: string, size: number, w: Weight, room: number) {
      const lines: string[] = [""];
      for (const word of clean(s).split(" ")) { const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word; if (measure(next, size, w) <= room || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(word); }
      return lines;
    },
    box(x: number, y: number, w: number, h: number, color: string) { page.drawRectangle({ x: x * k, y: PAGE.h - (y + h) * k, width: w * k, height: h * k, color: hex(color) }); },
  };
}

export async function reportPdf(r: Report): Promise<Uint8Array> {
  const b = await board(`${r.title}, ${r.period}`, r.company, SHEET.width);
  const L = SHEET.pad, R = SHEET.width - SHEET.pad, W = R - L;
  const table = (t: Table, y: number) => {
    const z = tableSizes(t.dense), size = t.dense ? 11 : 12;
    b.text(t.title, L, y + 8, { weight: 600, size: 12 });
    y += z.title;
    if (!t.rows.length) { b.text(t.empty, L, y + 7, { color: MUTED }); return y + 18; }
    const all = t.cols.reduce((n, c) => n + c.w, 0), edges: [number, number][] = [];
    let x = L;
    for (const c of t.cols) { const w = (c.w / all) * W; edges.push([x, x + w]); x += w; }
    const line = (cells: Cell[], mid: number, o: { size: number; weight?: 400 | 500 | 600; color?: string }) => cells.forEach((c, n) => {
      const last = n === t.cols.length - 1, [a, z2] = edges[n], room = z2 - a - (last ? 0 : 12);
      const weight = typeof c !== "string" && c.bold ? 500 : o.weight;
      b.text(textOf(c), t.cols[n].r ? z2 - (last ? 0 : 12) : a, mid, { ...o, weight, right: t.cols[n].r, room });
    });
    line(t.cols.map((c) => c.h), y + z.head / 2, { size: 11, weight: 500, color: MUTED });
    y += z.head;
    b.box(L, y - 1, W, 1, LINE);
    t.rows.forEach((row, n) => { line(row, y + z.row / 2, { size }); y += z.row; if (n < t.rows.length - 1 || t.total) b.box(L, y - 1, W, 1, "#e9f0f5"); });
    if (t.total) { line(t.total, y + z.row / 2, { size, weight: t.dense ? 500 : 400 }); y += z.row; }
    return y;
  };
  r.pages.forEach((blocks, n) => {
    b.sheet();
    b.text(r.title, L, 48, { size: 16, weight: 600 });
    b.text(`${r.place}, ${r.period}`, L, 65);
    b.text(r.company, R, 50, { size: 11, color: MUTED, right: true });
    b.text(`Page ${n + 1} of ${r.pages.length}`, R, 66, { size: 11, color: MUTED, right: true });
    b.box(L, 87, W, 3, BLUE);
    let y = SHEET.pad + SHEET.head;
    for (const x of blocks) {
      y += x.k === "table" ? tableSizes(x.dense).gap : SHEET.gap;
      if (x.k === "lead") { for (const l of b.wrap(x.text, 13, 600, W)) { b.text(l, L, y + 8, { size: 13, weight: 600 }); y += 17; } }
      else if (x.k === "note") { for (const l of b.wrap(x.text, 11, 400, W)) { b.text(l, L, y + 8, { size: 11, color: MUTED }); y += 16; } }
      else if (x.k === "figures") {
        let at = L;
        for (const f of x.items) {
          const wide = Math.max(b.measure(f.label, 11, 400), b.measure(textOf(f.cell).replaceAll("₦", "N"), 16, 600) + 2);
          if (at > L && at + wide > R) { at = L; y += 46; }
          b.text(f.label, at, y + 8, { size: 11, color: MUTED }); b.text(textOf(f.cell), at, y + 27, { size: 16, weight: 600 });
          at += wide + 28;
        }
        y += 38;
      } else if (x.k === "bars") {
        b.text(x.title, L, y + 8, { weight: 600 });
        y += 22;
        const most = Math.max(1, ...x.items.map((i) => i.value)), slot = (W + 14) / x.items.length;
        x.items.forEach((i, m) => {
          const mid = L + slot * m + (slot - 14) / 2, h = Math.max(1, Math.round((i.value / most) * 72)), w = Math.min(44, slot - 14);
          b.text(i.shown, mid, y + 120 - 20 - h - 12, { size: x.items.length > 7 ? 9 : 11, weight: 600, center: true });
          b.box(mid - w / 2, y + 100 - h, w, h, BLUE);
          b.text(i.label, mid, y + 112, { size: x.items.length > 7 ? 9 : 11, color: MUTED, center: true });
        });
        y += 120;
      } else y = table(x, y);
    }
  });
  return b.doc.save();
}

/** One page that says what was paid, by whom and for what. */
export async function receiptPdf(c: { id: number; company: string; amount: number; currency: Currency; months: number; from: string | null; until: string | null; paidAt: Date | null; how: string | null; reference: string; live: boolean; refunded: number }): Promise<Uint8Array> {
  const seller = process.env.LEGAL_NAME?.trim() || APP_NAME, b = await board(`Receipt ${c.id}`, seller, SHEET.width), L = SHEET.pad, R = SHEET.width - SHEET.pad;
  b.sheet();
  b.text("Receipt", L, 52, { size: 22, weight: 600 }); b.text(seller, R, 52, { size: 13, weight: 600, right: true });
  b.box(L, 87, R - L, 3, BLUE);
  let y = 124;
  const line = (k: string, v: string) => { b.text(k, L, y, { color: MUTED }); b.text(v, L + 170, y, { weight: 500, room: R - L - 170 }); y += 28; b.box(L, y - 14, R - L, 1, LINE); };
  line("Receipt number", String(c.id)); line("Received from", c.company); if (c.paidAt) line("Paid on", dMonthYear(local(c.paidAt).date)); line("Paid with", c.how ?? "By hand"); line("Reference", c.reference);
  line("For", `${APP_NAME}, ${plural(c.months, "month")}${c.from && c.until ? `, ${dMonthYear(c.from)} to ${dMonthYear(c.until)}` : ""}`);
  y += 14; b.text("Amount paid", L, y, { size: 13, weight: 600 }); b.text(money(c.amount, c.currency), R, y, { size: 20, weight: 600, right: true });
  if (c.refunded) { y += 28; b.text("Given back", L, y); b.text(money(c.refunded, c.currency), R, y, { weight: 500, right: true }); }
  if (!c.live) { y += 40; b.text("This was a test. No money was moved.", L, y, { weight: 600, color: "#b42318" }); }
  return b.doc.save();
}

export type InvoicePaper = {
  number: string; from: string; letterhead: { address?: string; taxNo?: string; bank?: string }; to: string; toAddress: string | null; contractNo: string; sentOn: string | null; dueOn: string; currency: Currency;
  lines: { text: string; sub: string; amount: number }[]; net: number; taxes: { name: string; pct: number; amount: number }[]; credit: number; total: number; note: string | null; draft: boolean;
};
/** An invoice to a client, on as many pages as it needs. */
export async function invoicePdf(v: InvoicePaper): Promise<Uint8Array> {
  const b = await board(`Invoice ${v.number}`, v.from, SHEET.width), L = SHEET.pad, R = SHEET.width - SHEET.pad, W = R - L, END = SHEET.height - 70;
  b.sheet();
  b.text(v.draft ? "Draft invoice" : "Invoice", L, 52, { size: 22, weight: 600 }); b.text(v.from, R, 48, { size: 13, weight: 600, right: true });
  let side = 66;
  for (const l of [...(v.letterhead.address ? b.wrap(v.letterhead.address, 11, 400, 280) : []), ...(v.letterhead.taxNo ? [`Tax number ${v.letterhead.taxNo}`] : [])]) { b.text(l, R, side, { size: 11, color: MUTED, right: true }); side += 15; }
  let y = Math.max(96, side + 6);
  b.box(L, y, W, 3, BLUE); y += 28;
  b.text("To", L, y, { size: 11, color: MUTED }); b.text("Invoice number", L + W / 2, y, { size: 11, color: MUTED }); b.text("Due on", R, y, { size: 11, color: MUTED, right: true }); y += 18;
  b.text(v.to, L, y, { weight: 600, room: W / 2 - 20 }); b.text(v.number, L + W / 2, y, { weight: 600 }); b.text(dMonthYear(v.dueOn), R, y, { weight: 600, right: true }); y += 16;
  const under = v.toAddress ? b.wrap(v.toAddress, 11, 400, W / 2 - 20) : [];
  under.forEach((l, n) => b.text(l, L, y + n * 15, { size: 11, color: MUTED }));
  b.text([v.sentOn && `Sent on ${dMonthYear(v.sentOn)}`, v.contractNo && `contract ${v.contractNo}`].filter(Boolean).join(", "), L + W / 2, y, { size: 11, color: MUTED, room: W / 2 }); y += Math.max(1, under.length) * 15 + 18;
  b.box(L, y, W, 1, LINE); y += 6;
  const room = (need: number) => { if (y + need > END) { b.sheet(); y = 60; } };
  for (const l of v.lines) {
    const text = b.wrap(l.text, 12, 500, W - 150);
    room(text.length * 16 + 26);
    text.forEach((t, n) => b.text(t, L, y + 12 + n * 16, { weight: 500 }));
    b.text(money(l.amount, v.currency), R, y + 12, { weight: 500, right: true });
    y += text.length * 16 + 6;
    if (l.sub) { b.text(l.sub, L, y + 6, { size: 11, color: MUTED }); y += 14; }
    y += 8; b.box(L, y, W, 1, LINE); y += 4;
  }
  room(60 + v.taxes.length * 22);
  y += 10;
  const sum = (k: string, a: number, big?: boolean) => { b.text(k, R - 150, y, { right: true, size: big ? 13 : 12, weight: big ? 600 : 400 }); b.text(money(a, v.currency), R, y, { right: true, size: big ? 16 : 12, weight: big ? 600 : 500 }); y += big ? 30 : 22; };
  if (v.taxes.length || v.credit) sum("Before tax", v.net);
  for (const t of v.taxes) sum(`${t.name}, ${t.pct}%`, t.amount);
  if (v.credit) sum("Taken off", -v.credit);
  sum("Total", v.total, true);
  for (const [k, s] of [["How to pay", v.letterhead.bank], ["Note", v.note]] as const) if (s) { const t = s.split("\n").flatMap((p) => b.wrap(p, 12, 400, W)); room(30 + t.length * 17); b.text(k, L, y, { weight: 600 }); y += 18; for (const l of t) { b.text(l, L, y); y += 17; } y += 10; }
  return b.doc.save();
}
