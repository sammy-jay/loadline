import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { today } from "@/lib/clock";
import { canSeeFile } from "@/data/search";
import { getContractors, getFiles, papersToChase } from "@/data/tables";
import { fileHref } from "@/data/links";
import { Files } from "./view";

export const metadata: Metadata = { title: "Files" };
export default async function Page() {
  const s = await requireSession();
  const files = (await getFiles(s.company.id)).filter((f) => canSeeFile(s.user.role, f));
  const cons = await getContractors(s.company.id);
  const chase = papersToChase(files, today());
  return <Files rows={files.map((f) => ({ id: f.id, name: f.name, type: f.type, bytes: f.bytes, missing: f.missing, label: f.belongsLabel, sub: f.belongsSub, href: fileHref(f), addedBy: f.addedBy, addedOn: f.addedOn, expiresOn: f.expiresOn, keys: [f.details.waybill, f.details.supplier].filter(Boolean).join(" ") })).sort((a, b) => Number(a.missing) - Number(b.missing))}
    chase={chase.map((p) => ({ id: p.file.id, asked: !!p.file.askedAt, who: cons.find((c) => c.id === p.file.contractorId)?.name ?? p.file.belongsLabel, name: p.name.toLowerCase(), state: p.state, days: p.days, reach: !!cons.find((c) => c.id === p.file.contractorId)?.contactEmail }))} />;
}
