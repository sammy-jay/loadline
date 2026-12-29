import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { canImport } from "@/actions/import";
import { getImport } from "@/data/imports";
import { Match } from "./view";

export const metadata: Metadata = { title: "Match your columns" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession(), im = await getImport(s.company.id, Number((await params).id));
  if (!im || !canImport(s.user.role, im.kind)) notFound();
  if (im.status !== "open") redirect(`/import/${im.id}/done`);
  const examples = im.columns.map((_, n) => im.rows.slice(0, 3).map((r) => r[n] || "blank"));
  // Ambiguous when every date in the column could be read both ways, or not at all.
  return <Match im={{ id: im.id, kind: im.kind, filename: im.filename, sheet: im.sheet, columns: im.columns, mapping: im.mapping, dateOrder: im.dateOrder, onExisting: im.onExisting }} examples={examples} plain={im.columns.map((_, n) => im.rows.every((r) => !r[n] || /^\d{4}-\d{2}-\d{2}$/.test(r[n])))} />;
}
