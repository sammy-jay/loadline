import type { DB, Row } from "@/db";
import type { TableName } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { Refuse } from "@/actions/refuse";
import { APP_NAME } from "@/lib/app";
import { today } from "@/lib/clock";
import { dMonthYear, local } from "@/lib/dates";
import { fileSize } from "@/lib/format";
import { hireCost } from "@/lib/hire";
import { invoiceFile } from "@/lib/invoice-pdf";
import { words } from "@/lib/sides";
import type { Cell, Report } from "@/lib/report-model";
import { fetchKept } from "@/lib/storage";
import { csv, zip } from "@/lib/zip";
import { canSeeFile } from "./search";
import { getContractors, getFiles, getRentals } from "./tables";

type Files = { name: string; data: Buffer }[];
/** Kept in cents or kobo, and written out as whole units with two decimals. */
const MONEY = new Set(["amount", "dayRate", "standbyRate", "contractValue", "openingCertified", "openingPaid", "buyPrice", "price", "hourRate", "extra", "cost", "credit"]);
/** Never leaves the database: secrets, and what only means something inside it. */
const SECRET = new Set(["companyId", "passwordHash", "second", "readAlerts", "emails", "summaryOn", "key", "storageKey", "html", "attachments", "verifiedAt", "signature", "byId", "byUserId", "twin", "undo"]);
const label = (k: string) => k.replace(/([A-Z])/g, " $1").replace(/^./, (x) => x.toUpperCase()).replace(/ On$/, " on").replace(/ Id$/, " number");
const major = (n: unknown) => (typeof n === "number" ? (n / 100).toFixed(2) : n);

/** One table as a sheet of text, with a heading for every field that is filled in somewhere. */
export function sheet(rows: object[], drop: string[] = []): Buffer {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))].filter((k) => !SECRET.has(k) && !drop.includes(k));
  return Buffer.from(csv([keys.map(label), ...rows.map((r) => keys.map((k) => { const v = (r as Record<string, unknown>)[k]; return MONEY.has(k) ? major(v) : Array.isArray(v) && v.every((x) => typeof x === "string") ? v.join("; ") : v; }))]));
}
const SHEETS: [TableName, string][] = [
  ["sites", "Sites"], ["users", "Team"], ["contractors", "Contractors and clients"], ["rentals", "Hires"], ["invoices", "Bills and invoices"], ["payments", "Payments"], ["equipment", "Equipment"], ["tickets", "Job tickets"], ["quotes", "Quotes"], ["budgets", "Budgets"], ["requests", "Requests"],
  ["stock", "Stock"], ["movements", "Stock movements"], ["deliveries", "Deliveries"], ["counts", "Stock counts"], ["tanks", "AGO tanks"], ["agoDays", "AGO by day"], ["agoServices", "AGO services"], ["agoUses", "AGO use by service"], ["agoDeliveries", "AGO received"], ["agoDips", "AGO dips"],
  ["backloads", "Backloads"], ["backloadLines", "Backload units"], ["files", "Files"], ["talks", "Messages about bills"], ["results", "Savings and recovered money"], ["rates", "Exchange rates"], ["tasks", "Tasks"], ["activity", "Activity log"], ["history", "Record history"],
];
/** The most that is put in one download. Bigger than this and the files are listed, to be taken one at a time. */
const MOST = 250 * 1024 * 1024;

/** Adds kept files until there is no more room. Returns the names of those left out. */
async function addFiles(out: Files, rows: Row<"files">[], folder: string) {
  const left: string[] = [];
  let size = 0;
  for (const f of rows) {
    if (!f.storageKey || f.missing) continue;
    if ((size += f.bytes ?? 0) > MOST) { left.push(`${f.name} (${fileSize(f.bytes ?? 0)})`); continue; }
    out.push({ name: `${folder}/${f.id} ${f.name}`, data: await fetchKept(f.storageKey) });
  }
  if (left.length) out.push({ name: `${folder}/LEFT OUT.txt`, data: Buffer.from(`These did not fit. Open each one in ${APP_NAME} to download it.\r\n\r\n${left.join("\r\n")}\r\n`) });
}
async function shareSheets(db: DB, companyId: number, rentalIds?: number[]) {
  const mine = rentalIds ? { $in: rentalIds } : undefined;
  const shares = [...(await db.shares.find({ inId: companyId, ...(mine ? { inRentalId: mine } : {}) })), ...(await db.shares.find({ outId: companyId, ...(mine ? { outRentalId: mine } : {}) }))];
  const steps = shares.length ? await db.shareSteps.find({ shareId: { $in: shares.map((x) => x.id) } }, { sort: { id: 1 } }) : [];
  return { shares, steps };
}

/** Everything a company put in, as spreadsheets and the files themselves. */
export async function companyExport(db: DB, s: Session): Promise<Buffer> {
  const id = s.company.id, out: Files = [];
  for (const [t, name] of SHEETS) {
    const rows = (await (db[t] as DB["sites"]).find({ companyId: id }, { sort: { id: 1 } })) as object[];
    if (rows.length) out.push({ name: `${name}.csv`, data: sheet(rows, ["lines"]) });
    if (t === "invoices" || t === "quotes") { const lines = (rows as { id: number; number: string | null; lines: object[] }[]).flatMap((x) => x.lines.map((l) => ({ [t === "invoices" ? "invoice" : "quote"]: x.number ?? x.id, ...l }))); if (lines.length) out.push({ name: `${name}, lines.csv`, data: sheet(lines) }); }
  }
  const { shares, steps } = await shareSheets(db, id);
  if (shares.length) out.push({ name: "Shared hires.csv", data: sheet(shares, ["guest"]) }, { name: "What was agreed.csv", data: sheet(steps) });
  out.unshift({ name: "READ ME.txt", data: Buffer.from(`${s.company.name}\r\nEverything kept in ${APP_NAME} on ${dMonthYear(today())}.\r\n\r\nEach .csv opens in Excel. Amounts are in the currency of the same row. Times are in UTC.\r\nUploaded files are in the folder "Files", with the number they have in "Files.csv".\r\nPasswords and sign-in codes are not in here.\r\n`) });
  await addFiles(out, await db.files.find({ companyId: id, removedAt: null }, { sort: { id: 1 } }), "Files");
  return zip(out);
}

/** All there is about one contract: what was hired, billed, paid, agreed and said, the log and the papers. */
export async function auditPack(db: DB, s: Session, contractorId: number, statement: (con: number) => Promise<Uint8Array>): Promise<{ name: string; data: Buffer } | null> {
  const id = s.company.id, con = await db.contractors.one({ id: contractorId, companyId: id });
  if (!con) return null;
  const co = (await db.companies.one({ id }))!, mine = { companyId: id }, out: Files = [], on = today(), say = words(con.side);
  const [hires, bills, tickets, quotes] = await Promise.all([getRentals(id, con.side).then((x) => x.filter((r) => r.contractorId === con.id)), db.invoices.find({ ...mine, contractorId: con.id }, { sort: { id: 1 } }), db.tickets.find({ ...mine, contractorId: con.id }), db.quotes.find({ ...mine, contractorId: con.id })]);
  const ids = { rental: hires.map((r) => r.id), invoice: bills.map((i) => i.id), ticket: tickets.map((t) => t.id), quote: quotes.map((q) => q.id), contractor: [con.id] };
  const [pays, talks, files, found, log] = await Promise.all([
    db.payments.find({ ...mine, invoiceId: { $in: ids.invoice } }), db.talks.find({ ...mine, invoiceId: { $in: ids.invoice } }), getFiles(id), db.results.find(mine),
    db.activity.find({ ...mine, $or: Object.entries(ids).map(([entity, x]) => ({ entity, entityId: { $in: x } })) } as never, { sort: { id: 1 } }),
  ]);
  out.push({ name: "Statement.pdf", data: Buffer.from(await statement(con.id)) });
  out.push({ name: "Hires.csv", data: sheet(hires.map((r) => { const c = hireCost(r, on); return { code: r.code, name: r.name, serial: r.serial, waybill: r.waybill, startOn: r.startOn, plannedOffHire: r.endOn, returnedOn: r.returnedOn, currency: r.currency, dayRate: r.dayRate, standbyRate: r.standbyRate, rateChanges: r.rates, dayTypes: r.marks, daysCharged: c.days, cost: c.cost }; })) });
  if (bills.length) out.push({ name: `${say.bills}.csv`, data: sheet(bills, ["lines"]) }, { name: `${say.bills}, lines.csv`, data: sheet(bills.flatMap((b) => b.lines.map((l) => ({ invoice: b.number ?? b.id, ...l })))) });
  if (pays.length) out.push({ name: "Payments.csv", data: sheet(pays.map((p) => ({ invoice: bills.find((b) => b.id === p.invoiceId)?.number ?? p.invoiceId, amount: p.amount, currency: con.currency, paidOn: p.paidOn, reference: p.reference }))) });
  if (tickets.length) out.push({ name: "Job tickets.csv", data: sheet(tickets.map((t) => ({ ...t, signedBy: t.signature?.name ?? "", signedAt: t.signature?.at ?? "" }))) });
  if (quotes.length) out.push({ name: "Quotes.csv", data: sheet(quotes) });
  if (talks.length) out.push({ name: "Messages.csv", data: sheet(talks) });
  const own = found.filter((r) => ids.rental.includes(r.rentalId ?? 0) || ids.invoice.includes(r.invoiceId ?? 0));
  if (own.length) out.push({ name: "Savings and recovered money.csv", data: sheet(own) });
  const { shares, steps } = ids.rental.length ? await shareSheets(db, id, ids.rental) : { shares: [], steps: [] };
  if (shares.length) out.push({ name: "What was agreed.csv", data: sheet(steps.map((x) => ({ item: shares.find((h) => h.id === x.shareId)?.item, ...x }))) });
  out.push({ name: "Activity log.csv", data: sheet(log) });
  for (const b of bills) if (b.status !== "draft" && (b.lines.length || b.taxes.length)) { const f = await invoiceFile(b, con, co); out.push({ name: `${say.bills}/${f.filename}`, data: f.content }); }
  await addFiles(out, files.filter((f) => canSeeFile(s.user.role, f) && (f.contractorId === con.id || (!!f.entity && f.entity in ids && ids[f.entity as keyof typeof ids].includes(f.entityId ?? 0)))), "Files");
  return { name: `${con.shortName} ${con.contractNo}, audit pack.zip`, data: zip(out) };
}

/** Bills, invoices and payments of a stretch of time, one line each, the way accounting programs take them in. */
export async function accountsSheet(db: DB, s: Session, from: string, to: string): Promise<Report> {
  const id = s.company.id, say = words(s.side), cons = await getContractors(id, s.side), by = new Map(cons.map((c) => [c.id, c])), inside = (d: string) => d >= from && d <= to;
  const [bills, pays] = await Promise.all([db.invoices.find({ companyId: id, status: "open" }), db.payments.find({ companyId: id })]), all = new Map(bills.map((b) => [b.id, b]));
  const cash = (n: number, c: "USD" | "NGN"): Cell => ({ v: (n / 100).toFixed(2), n: n / 100, f: c }), day = (d: string): Cell => ({ v: d, on: d });
  const rows: { on: string; cells: Cell[] }[] = [];
  for (const b of bills) {
    const c = by.get(b.contractorId), on = b.sentOn ?? b.dueOn;
    if (!c || !inside(on)) continue;
    const tax = b.taxes.reduce((n, t) => n + t.amount, 0);
    rows.push({ on, cells: [day(on), say.bill, b.number ?? `No number, ${b.id}`, c.name, c.contractNo, b.period, cash(b.amount - tax, c.currency), cash(tax, c.currency), cash(b.amount, c.currency), c.currency, day(b.dueOn)] });
  }
  for (const p of pays) {
    const b = all.get(p.invoiceId), c = b && by.get(b.contractorId);
    if (b && c && inside(p.paidOn)) rows.push({ on: p.paidOn, cells: [day(p.paidOn), "Payment", p.reference ?? `Payment ${p.id}`, c.name, c.contractNo, `For ${b.number ?? b.period}`, cash(-p.amount, c.currency), cash(0, c.currency), cash(-p.amount, c.currency), c.currency, ""] });
  }
  rows.sort((a, b) => a.on.localeCompare(b.on));
  return { report: "money", title: "For your accounts", company: s.company.name, place: s.company.name, period: `${dMonthYear(from)} to ${dMonthYear(to)}`, pages: [[{ k: "note", text: `${say.bills} are dated on the day they were sent, or the day they fall due when that is not known. Payments are minus amounts.` }, { k: "table", title: "Entries", empty: "Nothing in this period.", cols: ["Date", "Type", "Document", "Account", "Contract", "For", "Net", "Tax", "Gross", "Currency", "Due"].map((h, n) => ({ h, w: 9, r: n > 5 && n < 9 })), rows: rows.map((r) => r.cells) }]] };
}
/** Only whoever runs the company may take everything out. */
export function mayExport(s: Session) { if (s.user.role !== "Super admin") throw new Refuse("Only a super admin can download everything", 403); }
export const stampOf = (at: Date) => local(at).date;
