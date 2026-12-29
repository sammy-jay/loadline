import { and, eq } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Tx } from "@/actions/engine";
import { checkRows, type World } from "@/lib/import";

export type ImportRow = typeof t.imports.$inferSelect;
/** The sites, contractors and serial numbers an import is compared with. */
export async function importWorld(db: Tx | Awaited<ReturnType<typeof getDb>>, companyId: number, im: Pick<ImportRow, "kind" | "dateOrder">): Promise<World> {
  const sites = await db.select({ id: t.sites.id, name: t.sites.name }).from(t.sites).where(eq(t.sites.companyId, companyId));
  const contractors = await db.select({ id: t.contractors.id, name: t.contractors.name, key: t.contractors.contractNo }).from(t.contractors).where(eq(t.contractors.companyId, companyId));
  const existing = im.kind === "inventory" ? await db.select({ id: t.stock.id, key: t.stock.serial }).from(t.stock).where(eq(t.stock.companyId, companyId))
    : im.kind === "rentals" ? await db.select({ id: t.rentals.id, key: t.rentals.serial }).from(t.rentals).where(eq(t.rentals.companyId, companyId))
      : contractors;
  return { sites, contractors, existing, order: im.dateOrder };
}
export async function getImport(companyId: number, id: number) {
  if (!Number.isInteger(id)) return null;
  const db = await getDb();
  const [im] = await db.select().from(t.imports).where(and(eq(t.imports.id, id), eq(t.imports.companyId, companyId)));
  return im ?? null;
}
export async function checkedImport(companyId: number, im: ImportRow) {
  const world = await importWorld(await getDb(), companyId, im);
  // Rows that are already in Loadline are finished with.
  const done = new Set((im.fixes._done?.rows ?? "").split(",").filter(Boolean).map(Number));
  return { world, rows: checkRows(im.kind, im.rows, im.mapping, im.fixes, world).filter((r) => !done.has(r.row)) };
}
