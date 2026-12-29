import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { local } from "@/lib/dates";
import { canSeeFile } from "@/data/search";
import { getContractors, getFiles, getHistory, getRentals } from "@/data/tables";
import { Contractor } from "./view";

type P = { params: Promise<{ id: string }> };
const load = async (p: P["params"]) => { const s = await requireSession(); const { id } = await p; return { s, c: (await getContractors(s.company.id)).find((x) => String(x.id) === id) }; };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await load(params)).c?.name ?? "Contractor" }; }
export default async function Page({ params }: P) {
  const { s, c } = await load(params);
  if (!c) notFound();
  const id = s.company.id, on = today(), money = can(s.user.role, "Service charges", "View"), hire = can(s.user.role, "Rentals", "View");
  const [rentals, files, history] = await Promise.all([getRentals(id), getFiles(id), getHistory(id, "contractor")]);
  const own = rentals.filter((r) => r.contractorId === c.id), papers = files.filter((f) => f.contractorId === c.id && canSeeFile(s.user.role, f));
  const past = [
    ...history.filter((h) => h.entityId === c.id).map((h) => ({ on: local(h.at).date, text: h.text })),
    ...(money ? c.invoices.flatMap((i) => [...(i.dueOn < on ? [{ on: i.dueOn, text: `${i.number ?? i.period} fell due` }] : []), ...(i.paidOn && i.balance <= 0 ? [{ on: i.paidOn, text: `${i.number ?? i.period} paid` }] : [])]) : []),
    ...(hire ? own.flatMap((r) => [...(r.startOn <= on ? [{ on: r.startOn, text: `${r.shortName} went on hire` }] : []), ...(r.returnedOn ? [{ on: r.returnedOn, text: `${r.shortName} returned` }] : [])]) : []),
  ].sort((a, b) => b.on.localeCompare(a.on));
  const { invoices, ...rest } = c;
  return <Contractor key={c.id} past={past} rentals={hire ? own.sort((a, b) => Number(!!a.returnedOn) - Number(!!b.returnedOn)) : []}
    c={money ? c : { ...rest, invoices: [], next: null, balance: 0, certified: 0, paid: 0, contractValue: 0, openingCertified: 0, openingPaid: 0 }}
    files={papers.map((f) => ({ id: f.id, name: f.name, type: f.type, addedBy: f.addedBy, expiresOn: f.expiresOn, missing: f.missing, entity: f.entity, entityId: f.entityId }))} />;
}
