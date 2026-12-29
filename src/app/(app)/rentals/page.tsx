import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getFiles, getHistory, getRentals, papersToChase, paperPill, paperName } from "@/data/tables";
import { canSeeFile } from "@/data/search";
import { rentalHistory } from "@/data/history";
import { today } from "@/lib/clock";
import { Rentals } from "./view";

export const metadata: Metadata = { title: "Rentals" };
export default async function Page() {
  const s = await requireSession("Rentals");
  const id = s.company.id, on = today();
  const [rentals, files, history] = await Promise.all([getRentals(id), getFiles(id), getHistory(id, "rental")]);
  const chase = papersToChase(files, on);
  return <Rentals rows={rentals.map((r) => ({
    ...r, site: s.sites.find((x) => x.id === r.siteId)?.name ?? "", past: rentalHistory(r, history, on),
    files: files.filter((f) => f.entity === "rental" && f.entityId === r.id && canSeeFile(s.user.role, f)).map((f) => { const p = chase.find((c) => c.file.id === f.id); return { id: f.id, name: paperName(f), pill: p ? paperPill(p) : null }; }),
  }))} />;
}
