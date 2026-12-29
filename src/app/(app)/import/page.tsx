import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import type { ImportKind } from "@/db/schema";
import { canImport } from "@/actions/import";
import { KINDS } from "@/lib/import";
import { ChooseFile } from "./view";

export const metadata: Metadata = { title: "Import from Excel" };
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const s = await requireSession(), { kind } = await searchParams;
  const open = (Object.keys(KINDS) as ImportKind[]).filter((k) => canImport(s.user.role, k));
  if (!open.length) redirect("/no-access?area=Import");
  const im = t.imports;
  const rows = await (await getDb()).select({ id: im.id, kind: im.kind, filename: im.filename, sheet: im.sheet, columns: im.columns, rows: im.rows }).from(im).where(and(eq(im.companyId, s.company.id), eq(im.status, "open"), eq(im.createdBy, s.user.name))).orderBy(desc(im.id)).limit(5);
  return <ChooseFile open={open} first={open.includes(kind as ImportKind) ? (kind as ImportKind) : open[0]} waiting={rows.map((r) => ({ id: r.id, kind: r.kind, filename: r.filename, sheet: r.sheet, columns: r.columns.length, rows: r.rows.length }))} />;
}
