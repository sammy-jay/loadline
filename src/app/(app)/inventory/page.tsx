import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import { getBackloads, getDeliveries, getStock } from "@/data/tables";
import { today } from "@/lib/clock";
import { dm, local } from "@/lib/dates";
import { Inventory } from "./view";

export const metadata: Metadata = { title: "Inventory" };
export default async function Page({ searchParams }: { searchParams: Promise<{ received?: string }> }) {
  const s = await requireSession("Inventory");
  const id = s.company.id, on = today();
  const db = await getDb();
  const [stock, deliveries, backloads, moves] = await Promise.all([
    getStock(id), getDeliveries(id), getBackloads(id),
    db.select().from(t.movements).where(eq(t.movements.companyId, id)).orderBy(desc(t.movements.at), desc(t.movements.id)).limit(2000),
  ]);
  const want = Number((await searchParams).received);
  const done = backloads.find((b) => b.id === want && b.status === "received");
  return <Inventory
    rows={stock.map((x) => ({
      id: x.id, name: x.name, code: x.code, serial: x.serial, siteId: x.siteId, unit: x.unit, onHand: x.onHand, minimum: x.minimum, atRepair: x.atRepair,
      countedOn: x.countedAt ? local(x.countedAt).date : null,
      vessel: backloads.filter((b) => b.status === "sailing").flatMap((b) => b.lines.filter((l) => l.toStockId === x.id && l.quantity).map((l) => ({ backloadId: b.id, number: b.number, quantity: l.quantity!, dueAt: b.dueAt?.toISOString() ?? null }))),
      coming: deliveries.filter((d) => d.stockId === x.id && d.status !== "received").map((d) => ({ id: d.id, quantity: d.quantity ?? 0, unit: d.unit ?? x.unit, waybill: d.waybill, supplier: d.supplier, dueOn: d.dueOn, arrived: d.status === "arrived" })),
      waybills: deliveries.filter((d) => d.stockId === x.id && d.waybill).map((d) => d.waybill!),
      past: moves.filter((m) => m.stockId === x.id && m.note).slice(0, 8).map((m) => ({ on: dm(local(m.at).date), text: m.note! })),
    }))}
    moves={moves.slice(0, 60).map((m) => ({ id: m.id, at: m.at.toISOString(), title: m.title, movement: m.movement, reference: m.reference, quantity: m.quantity, by: m.by }))}
    movedToday={moves.filter((m) => local(m.at).date === on).length}
    received={done ? { id: done.id, number: done.number, items: done.lines.filter((l) => l.toStockId && !l.missing).reduce((n, l) => n + (l.quantity ?? 0), 0), site: done.to.name } : null}
  />;
}
