import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getBackloads, getRentals, getStock } from "@/data/tables";
import { lineOutcome } from "@/lib/outcome";
import { Manifest } from "./view";

type P = { params: Promise<{ id: string }> };
const load = async (p: P["params"]) => { const s = await requireSession("Backload"); const { id } = await p; return { s, b: (await getBackloads(s.company.id)).find((x) => String(x.id) === id) }; };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await load(params)).b?.number ?? "Backload" }; }
export default async function Page({ params }: P) {
  const { s, b } = await load(params);
  if (!b) notFound();
  const [stock, rentals] = await Promise.all([getStock(s.company.id), getRentals(s.company.id)]);
  return <Manifest key={b.id} b={b} outcomes={b.lines.map((l) => lineOutcome(l, { from: b.from.name, to: b.to.name, stock, rentals }))} />;
}
