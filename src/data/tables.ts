import { cache } from "react";
import { and, asc, desc, eq, gte, isNull } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import { addDays, dm, local } from "@/lib/dates";
import { now, today } from "@/lib/clock";
import { agoForecast, averageUse, dueState, reachesMinimum } from "@/lib/calc";

type Row<T extends { $inferSelect: unknown }> = T["$inferSelect"];
export type SiteRow = Row<typeof t.sites>;
export type CompanyRow = Row<typeof t.companies>;
export type FileRow = Row<typeof t.files>;
export type StockRow = Row<typeof t.stock>;
export type DeliveryRow = Row<typeof t.deliveries>;
export type TankRow = Row<typeof t.tanks>;
export type LineRow = Row<typeof t.backloadLines>;
export type HistoryRow = Row<typeof t.history>;
export type ActivityRow = Row<typeof t.activity>;
export type MovementRow = Row<typeof t.movements>;

export type RentalRow = Row<typeof t.rentals> & { contractor: string; contractorShort: string; contractNo: string };
export const getRentals = cache(async (companyId: number): Promise<RentalRow[]> => {
  const db = await getDb();
  const rows = await db.select({ r: t.rentals, c: t.contractors }).from(t.rentals)
    .innerJoin(t.contractors, eq(t.contractors.id, t.rentals.contractorId))
    .where(eq(t.rentals.companyId, companyId)).orderBy(asc(t.rentals.endOn), asc(t.rentals.id));
  return rows.map(({ r, c }) => ({ ...r, contractor: c.name, contractorShort: c.shortName, contractNo: c.contractNo }));
});

export type InvoiceRow = Row<typeof t.invoices> & { paid: number; balance: number; paidOn: string | null };
export type ContractorRow = Row<typeof t.contractors> & {
  certified: number; paid: number; balance: number;
  /** The unpaid invoice that falls due first. */
  next: InvoiceRow | null;
  invoices: InvoiceRow[];
};
export const getContractors = cache(async (companyId: number): Promise<ContractorRow[]> => {
  const db = await getDb();
  const [cons, invs, pays] = await Promise.all([
    db.select().from(t.contractors).where(eq(t.contractors.companyId, companyId)).orderBy(asc(t.contractors.id)),
    db.select().from(t.invoices).where(eq(t.invoices.companyId, companyId)).orderBy(asc(t.invoices.dueOn), asc(t.invoices.id)),
    db.select().from(t.payments).where(eq(t.payments.companyId, companyId)).orderBy(asc(t.payments.paidOn)),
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

export const getStock = cache(async (companyId: number): Promise<StockRow[]> =>
  (await getDb()).select().from(t.stock).where(eq(t.stock.companyId, companyId)).orderBy(asc(t.stock.id)));

export const getDeliveries = cache(async (companyId: number): Promise<DeliveryRow[]> =>
  (await getDb()).select().from(t.deliveries).where(eq(t.deliveries.companyId, companyId)).orderBy(asc(t.deliveries.dueOn), asc(t.deliveries.id)));

export type BackloadRow = Row<typeof t.backloads> & { lines: LineRow[]; from: SiteRow; to: SiteRow; kg: number };
export const getBackloads = cache(async (companyId: number): Promise<BackloadRow[]> => {
  const db = await getDb();
  const [rows, lines, sites] = await Promise.all([
    db.select().from(t.backloads).where(eq(t.backloads.companyId, companyId)).orderBy(desc(t.backloads.sailOn), desc(t.backloads.id)),
    db.select().from(t.backloadLines).where(eq(t.backloadLines.companyId, companyId)).orderBy(asc(t.backloadLines.line), asc(t.backloadLines.id)),
    getSites(companyId),
  ]);
  return rows.map((b) => {
    const own = lines.filter((l) => l.backloadId === b.id);
    return { ...b, lines: own, kg: own.reduce((s, l) => s + l.kg, 0), from: sites.find((x) => x.id === b.fromSiteId)!, to: sites.find((x) => x.id === b.toSiteId)! };
  });
});

export const getSites = cache(async (companyId: number): Promise<SiteRow[]> =>
  (await getDb()).select().from(t.sites).where(eq(t.sites.companyId, companyId)).orderBy(asc(t.sites.id)));
export const getTanks = cache(async (companyId: number): Promise<TankRow[]> =>
  (await getDb()).select().from(t.tanks).where(eq(t.tanks.companyId, companyId)).orderBy(asc(t.tanks.id)));

export const getFiles = cache(async (companyId: number): Promise<FileRow[]> =>
  (await getDb()).select().from(t.files).where(and(eq(t.files.companyId, companyId), isNull(t.files.removedAt))).orderBy(desc(t.files.addedOn), desc(t.files.id)));

export const getHistory = cache(async (companyId: number, entity: HistoryRow["entity"]): Promise<HistoryRow[]> =>
  (await getDb()).select().from(t.history).where(and(eq(t.history.companyId, companyId), eq(t.history.entity, entity))).orderBy(desc(t.history.at), desc(t.history.id)));

export type AgoDelivery = Row<typeof t.agoDeliveries> & { tank: string; siteId: number };
export type AgoDip = Row<typeof t.agoDips> & { tank: string; siteId: number };
export type AgoDay = Row<typeof t.agoDays> & { closing: number };
export type AgoSite = {
  site: SiteRow; tanks: TankRow[]; days: AgoDay[]; deliveries: AgoDelivery[]; dips: AgoDip[];
  litres: number; capacity: number; average: number; minimumOn: string | null; forecast: { on: string; litres: number }[];
};
/** One entry for each place that burns AGO. */
export const getAgo = cache(async (companyId: number, minimum: number): Promise<AgoSite[]> => {
  const db = await getDb();
  const from = addDays(today(), -400);
  const [sites, tanks, days, deliveries, dips] = await Promise.all([
    getSites(companyId), getTanks(companyId),
    db.select().from(t.agoDays).where(and(eq(t.agoDays.companyId, companyId), gte(t.agoDays.on, from))).orderBy(asc(t.agoDays.on)),
    db.select().from(t.agoDeliveries).where(and(eq(t.agoDeliveries.companyId, companyId), gte(t.agoDeliveries.on, from))).orderBy(desc(t.agoDeliveries.on), desc(t.agoDeliveries.id)),
    db.select().from(t.agoDips).where(and(eq(t.agoDips.companyId, companyId), gte(t.agoDips.on, from))).orderBy(desc(t.agoDips.at), desc(t.agoDips.id)),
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
export const getAgoServices = cache(async (companyId: number): Promise<AgoService[]> =>
  (await getDb()).select({ id: t.agoServices.id, name: t.agoServices.name, hidden: t.agoServices.hidden }).from(t.agoServices).where(eq(t.agoServices.companyId, companyId)).orderBy(asc(t.agoServices.sort), asc(t.agoServices.id)));
/** Litres for each service and day, oldest first. */
export const getAgoUses = cache(async (companyId: number) =>
  (await getDb()).select({ siteId: t.agoUses.siteId, on: t.agoUses.on, serviceId: t.agoUses.serviceId, litres: t.agoUses.litres, note: t.agoUses.note }).from(t.agoUses).where(and(eq(t.agoUses.companyId, companyId), gte(t.agoUses.on, addDays(today(), -400)))).orderBy(asc(t.agoUses.on)));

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
