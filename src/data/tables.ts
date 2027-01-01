import { getDb, type Row } from "@/db";
import type { Side } from "@/db/schema";
import { reader } from "@/lib/once";
import { addDays, dm, local } from "@/lib/dates";
import { now, today } from "@/lib/clock";
import { agoForecast, averageUse, dueState, reachesMinimum } from "@/lib/calc";

export type SiteRow = Row<"sites">;
export type CompanyRow = Row<"companies">;
export type FileRow = Row<"files">;
export type StockRow = Row<"stock">;
export type DeliveryRow = Row<"deliveries">;
export type TankRow = Row<"tanks">;
export type LineRow = Row<"backloadLines">;
export type HistoryRow = Row<"history">;
export type ActivityRow = Row<"activity">;
export type MovementRow = Row<"movements">;

/** Records from before there were two sides say nothing, and belong to "in". */
export const of = (side: Side) => (side === "in" ? { $ne: "out" as const } : ("out" as const));
export type RentalRow = Omit<Row<"rentals">, "countLast" | "breakdownPct"> & {
  contractor: string; contractorShort: string; contractNo: string;
  /** What counts for this hire, from itself, its contract or the company. */ countLast: boolean; breakdownPct: number;
  /** The last day both sides agreed on, while that day is still to come. */ agreedOff: string | null;
};
/** Hires of one side: "in" is what the company pays for, "out" what it is paid for. */
export const getRentals = reader(async (companyId: number, side: Side = "in"): Promise<RentalRow[]> => {
  const db = await getDb();
  const on = today(), [rows, cons, co] = await Promise.all([db.rentals.find({ companyId, side: of(side) }, { sort: { endOn: 1, id: 1 } }), db.contractors.find({ companyId, side: of(side) }), db.companies.one({ id: companyId })]);
  const by = new Map(cons.map((c) => [c.id, c]));
  return rows.map((r) => {
    const c = by.get(r.contractorId), agreedOff = r.returnedOn && r.returnedOn > on ? r.returnedOn : null;
    return {
      ...r, countLast: r.countLast ?? c?.countLast ?? co?.countLast ?? true, breakdownPct: r.breakdownPct ?? c?.breakdownPct ?? 0, agreedOff,
      // An agreed day that is still to come: it runs until then. A cancelled hire is over, and costs nothing.
      returnedOn: agreedOff ? null : r.returnedOn ?? (r.cancelledAt ? local(r.cancelledAt).date : null), endOn: agreedOff ?? r.endOn,
      contractor: c?.name ?? "", contractorShort: c?.shortName ?? "", contractNo: c?.contractNo ?? "",
    };
  });
});

export type InvoiceRow = Row<"invoices"> & { paid: number; balance: number; paidOn: string | null };
export type ContractorRow = Row<"contractors"> & {
  certified: number; paid: number; balance: number;
  /** The unpaid invoice that falls due first. */
  next: InvoiceRow | null;
  invoices: InvoiceRow[];
};
export const getContractors = reader(async (companyId: number, side: Side = "in"): Promise<ContractorRow[]> => {
  const db = await getDb();
  const [cons, invs, pays] = await Promise.all([
    db.contractors.find({ companyId, side: of(side) }, { sort: { id: 1 } }),
    // Drafts and cancelled ones are not owed by anyone.
    db.invoices.find({ companyId, status: { $nin: ["draft", "void"] } }, { sort: { dueOn: 1, id: 1 } }),
    db.payments.find({ companyId }, { sort: { paidOn: 1 } }),
  ]);
  const rows = cons.map((c) => {
    const invoices = invs.filter((i) => i.contractorId === c.id).map((i) => {
      const own = pays.filter((p) => p.invoiceId === i.id);
      const paid = own.reduce((s, p) => s + p.amount, 0);
      return { ...i, paid, balance: i.amount - paid, paidOn: own.at(-1)?.paidOn ?? null };
    });
    const certified = c.openingCertified + invoices.reduce((s, i) => s + i.amount, 0);
    const paid = c.openingPaid + invoices.reduce((s, i) => s + i.paid, 0);
    return { ...c, invoices, certified, paid, balance: certified - paid, next: invoices.find((i) => i.balance > 0) ?? null };
  });
  // Whoever must be paid first comes first. Settled contractors go last.
  const due = (c: ContractorRow) => c.next?.dueOn ?? "9999";
  return rows.sort((a, b) => due(a).localeCompare(due(b)) || a.id - b.id);
});

export const getStock = reader(async (companyId: number): Promise<StockRow[]> =>
  (await getDb()).stock.find({ companyId }, { sort: { id: 1 } }));

export const getDeliveries = reader(async (companyId: number): Promise<DeliveryRow[]> =>
  (await getDb()).deliveries.find({ companyId }, { sort: { dueOn: 1, id: 1 } }));

export type BackloadRow = Row<"backloads"> & { lines: LineRow[]; from: SiteRow; to: SiteRow; kg: number };
export const getBackloads = reader(async (companyId: number): Promise<BackloadRow[]> => {
  const db = await getDb();
  const [rows, lines, sites] = await Promise.all([
    db.backloads.find({ companyId }, { sort: { sailOn: -1, id: -1 } }),
    db.backloadLines.find({ companyId }, { sort: { line: 1, id: 1 } }),
    getSites(companyId),
  ]);
  return rows.map((b) => {
    const own = lines.filter((l) => l.backloadId === b.id);
    return { ...b, lines: own, kg: own.reduce((s, l) => s + l.kg, 0), from: sites.find((x) => x.id === b.fromSiteId)!, to: sites.find((x) => x.id === b.toSiteId)! };
  });
});

export const getSites = reader(async (companyId: number): Promise<SiteRow[]> =>
  (await getDb()).sites.find({ companyId }, { sort: { id: 1 } }));
export const getTanks = reader(async (companyId: number): Promise<TankRow[]> =>
  (await getDb()).tanks.find({ companyId }, { sort: { id: 1 } }));

export const getFiles = reader(async (companyId: number): Promise<FileRow[]> =>
  (await getDb()).files.find({ companyId, removedAt: null }, { sort: { addedOn: -1, id: -1 } }));

export const getHistory = reader(async (companyId: number, entity: HistoryRow["entity"]): Promise<HistoryRow[]> =>
  (await getDb()).history.find({ companyId, entity }, { sort: { at: -1, id: -1 } }));

export type AgoDelivery = Row<"agoDeliveries"> & { tank: string; siteId: number };
export type AgoDip = Row<"agoDips"> & { tank: string; siteId: number };
export type AgoDay = Row<"agoDays"> & { closing: number };
export type AgoSite = {
  site: SiteRow; tanks: TankRow[]; days: AgoDay[]; deliveries: AgoDelivery[]; dips: AgoDip[];
  litres: number; capacity: number; average: number; minimumOn: string | null; forecast: { on: string; litres: number }[];
};
/** One entry for each place that burns AGO. */
export const getAgo = reader(async (companyId: number, minimum: number): Promise<AgoSite[]> => {
  const db = await getDb();
  const from = addDays(today(), -400);
  const [sites, tanks, days, deliveries, dips] = await Promise.all([
    getSites(companyId), getTanks(companyId),
    db.agoDays.find({ companyId, on: { $gte: from } }, { sort: { on: 1 } }),
    db.agoDeliveries.find({ companyId, on: { $gte: from } }, { sort: { on: -1, id: -1 } }),
    db.agoDips.find({ companyId, on: { $gte: from } }, { sort: { at: -1, id: -1 } }),
  ]);
  const clock = local(now());
  const gone = (+clock.time.slice(0, 2) * 60 + +clock.time.slice(3)) / 1440;
  const place = new Map(tanks.map((x) => [x.id, x]));
  return sites.filter((s) => s.kind === "field").map((site) => {
    const own = tanks.filter((x) => x.siteId === site.id);
    const ledger = days.filter((d) => d.siteId === site.id).map((d) => ({ ...d, closing: d.opening + d.received - d.used }));
    const litres = own.reduce((s, x) => s + x.litres, 0);
    const average = averageUse(ledger, clock.date);
    return {
      site, tanks: own, days: ledger, litres, average, capacity: own.reduce((s, x) => s + x.capacity, 0),
      deliveries: deliveries.filter((d) => place.get(d.tankId)?.siteId === site.id).map((d) => ({ ...d, tank: place.get(d.tankId)!.name, siteId: site.id })),
      dips: dips.filter((d) => place.has(d.tankId)).map((d) => ({ ...d, tank: place.get(d.tankId)!.name, siteId: place.get(d.tankId)!.siteId })),
      minimumOn: own.length ? reachesMinimum(litres, average, minimum, clock.date, gone) : null,
      forecast: average > 0 ? agoForecast(litres, average, clock.date, gone, 7) : [],
    };
  });
});

export type AgoService = { id: number; name: string; hidden: boolean };
export const getAgoServices = reader(async (companyId: number): Promise<AgoService[]> =>
  (await (await getDb()).agoServices.find({ companyId }, { sort: { sort: 1, id: 1 } })).map(({ id, name, hidden }) => ({ id, name, hidden })));
/** Litres for each service and day, oldest first. */
export const getAgoUses = reader(async (companyId: number) =>
  (await (await getDb()).agoUses.find({ companyId, on: { $gte: addDays(today(), -400) } }, { sort: { on: 1 } })).map(({ siteId, on, serviceId, litres, note }) => ({ siteId, on, serviceId, litres, note })));

/** "KLU-0080 lifting certificate.pdf" becomes "Lifting certificate". */
export function paperName(f: { name: string }) {
  const s = f.name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/^[A-Z]{2,}-[\w-]*\d\w*\s+/, "");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export type Paper = { file: FileRow; name: string; state: "missing" | "expired" | "expiring"; days: number };
export function papersToChase(files: FileRow[], on: string): Paper[] {
  const out: Paper[] = [];
  for (const file of files) {
    if (file.missing) out.push({ file, name: paperName(file), state: "missing", days: 0 });
    else if (file.expiresOn && file.expiresOn <= addDays(on, 30)) {
      const days = Math.round((Date.parse(file.expiresOn) - Date.parse(on)) / 86400000);
      out.push({ file, name: paperName(file), state: days < 0 ? "expired" : "expiring", days: Math.abs(days) });
    }
  }
  return out.sort((a, b) => (a.state === "missing" ? 1 : 0) - (b.state === "missing" ? 1 : 0) || a.days - b.days);
}
export const paperPill = (p: Paper) =>
  p.state === "missing" ? { tone: "red" as const, label: "Missing" }
    : p.state === "expired" ? { tone: "red" as const, label: "Expired" }
      : { tone: "yellow" as const, label: `${p.days} day${p.days === 1 ? "" : "s"}` };
export const paperNote = (p: Paper) => (p.state === "expiring" ? `Expires ${dm(p.file.expiresOn!)}` : p.state === "expired" ? "Expired" : `${p.name.split(" ").pop()!.replace(/^./, (x) => x.toUpperCase())} missing`);
export { dueState };
