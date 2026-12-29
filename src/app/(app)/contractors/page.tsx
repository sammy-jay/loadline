import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { getContractors, getFiles, getRentals, paperNote, paperPill, papersToChase } from "@/data/tables";
import { Contractors } from "./view";

export const metadata: Metadata = { title: "Contractors" };
export default async function Page() {
  const s = await requireSession();
  const id = s.company.id, on = today(), money = can(s.user.role, "Service charges", "View");
  const [cons, rentals, files] = await Promise.all([getContractors(id), getRentals(id), getFiles(id)]);
  const chase = papersToChase(files, on).filter((p) => p.file.contractorId);
  return <Contractors
    rows={cons.map((c) => {
      const p = chase.find((x) => x.file.contractorId === c.id);
      return { id: c.id, name: c.name, shortName: c.shortName, service: c.service, contractNo: c.contractNo, currency: c.currency, onHire: rentals.filter((r) => r.contractorId === c.id && !r.returnedOn).length, balance: money ? c.balance : 0, dueOn: money ? c.next?.dueOn ?? null : null,
        papers: p ? { tone: paperPill(p).tone, label: paperNote(p) } : files.some((f) => f.contractorId === c.id && f.type === "Certificate") ? { tone: "green" as const, label: "Valid" } : { tone: "grey" as const, label: "None yet" } };
    })}
    chase={chase.map((p) => ({ id: p.file.id, name: p.name, who: cons.find((c) => c.id === p.file.contractorId)?.name ?? "", expiresOn: p.file.missing ? null : p.file.expiresOn, state: p.state, asked: !!p.file.askedAt, ...paperPill(p) }))} />;
}
