import { getDb, type DB, type Row } from "@/db";
import { checkRows, type World } from "@/lib/import";

export type ImportRow = Row<"imports">;
/** The sites, contractors and serial numbers an import is compared with. */
export async function importWorld(db: DB, companyId: number, im: Pick<ImportRow, "kind" | "dateOrder">): Promise<World> {
  const sites = await db.sites.find({ companyId });
  const contractors = (await db.contractors.find({ companyId })).map(({ id, name, contractNo }) => ({ id, name, key: contractNo }));
  const existing = im.kind === "contractors" ? contractors : (await (im.kind === "inventory" ? db.stock : db.rentals as unknown as DB["stock"]).find({ companyId })).map((x) => ({ id: x.id, key: x.serial }));
  return { sites: sites.map(({ id, name }) => ({ id, name })), contractors, existing, order: im.dateOrder };
}
export async function getImport(companyId: number, id: number) {
  if (!Number.isInteger(id)) return null;
  const db = await getDb();
  const im = await db.imports.one({ id, companyId });
  return im ?? null;
}
export async function checkedImport(companyId: number, im: ImportRow) {
  const world = await importWorld(await getDb(), companyId, im);
  // Rows that are already in Loadline are finished with.
  const done = new Set((im.fixes._done?.rows ?? "").split(",").filter(Boolean).map(Number));
  return { world, rows: checkRows(im.kind, im.rows, im.mapping, im.fixes, world).filter((r) => !done.has(r.row)) };
}
