import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { canImport } from "@/actions/import";
import { getImport } from "@/data/imports";
import { Done } from "./view";

export const metadata: Metadata = { title: "Import finished" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession(), im = await getImport(s.company.id, Number((await params).id));
  if (!im || !canImport(s.user.role, im.kind)) notFound();
  if (im.status === "open" || !im.result) redirect(`/import/${im.id}/match`);
  const { added, updated, left, places } = im.result;
  return <Done im={{ id: im.id, kind: im.kind, filename: im.filename, by: im.createdBy, at: (im.finishedAt ?? im.createdAt).toISOString(), undone: im.status === "undone", added, updated, left, places }} />;
}
