import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { canImport } from "@/actions/import";
import { checkedImport, getImport } from "@/data/imports";
import { can } from "@/lib/roles";
import { Check } from "./view";

export const metadata: Metadata = { title: "Check before you import" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession(), im = await getImport(s.company.id, Number((await params).id));
  if (!im || !canImport(s.user.role, im.kind)) notFound();
  if (im.status === "undone" || (im.status === "done" && !im.result?.left)) redirect(`/import/${im.id}/done`);
  const { rows, world } = await checkedImport(s.company.id, im);
  return <Check im={{ id: im.id, kind: im.kind, onExisting: im.onExisting, total: im.rows.length, again: im.status === "done" }} names={{ site: world.sites.map((x) => x.name), contractor: world.contractors.map((x) => x.name) }} addPlace={can(s.user.role, "People and roles", "Full")}
    rows={rows.map((r) => ({ row: r.row, item: r.item, state: r.state, problem: r.problem, detail: r.detail, update: im.onExisting === "update" || (im.onExisting === "ask" && im.fixes[r.row]?._existing === "update") }))} />;
}
