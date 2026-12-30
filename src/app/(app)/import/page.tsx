import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import type { ImportKind } from "@/db/schema";
import { canImport } from "@/actions/import";
import { KINDS } from "@/lib/import";
import { ChooseFile } from "./view";

export const metadata: Metadata = { title: "Import from Excel" };
export default async function Page({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const s = await requireSession(), { kind } = await searchParams;
  const open = (Object.keys(KINDS) as ImportKind[]).filter((k) => canImport(s.user.role, k));
  if (!open.length) redirect("/no-access?area=Import");
  const rows = await (await getDb()).imports.find({ companyId: s.company.id, status: "open", createdBy: s.user.name }, { sort: { id: -1 }, limit: 5 });
  return <ChooseFile open={open} first={open.includes(kind as ImportKind) ? (kind as ImportKind) : open[0]} waiting={rows.map((r) => ({ id: r.id, kind: r.kind, filename: r.filename, sheet: r.sheet, columns: r.columns.length, rows: r.rows.length }))} />;
}
