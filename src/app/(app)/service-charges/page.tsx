import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getContractors, getFiles } from "@/data/tables";
import { canSeeFile } from "@/data/search";
import { ServiceCharges } from "./view";

export const metadata: Metadata = { title: "Service charges" };
export default async function Page() {
  const s = await requireSession("Service charges");
  const [rows, files] = await Promise.all([getContractors(s.company.id), getFiles(s.company.id)]);
  return <ServiceCharges rows={rows} papers={files.filter((f) => f.type === "Invoice" && f.entity === "invoice" && canSeeFile(s.user.role, f)).map((f) => [f.entityId!, f.id])} />;
}
