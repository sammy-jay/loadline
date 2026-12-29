import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getBackloads } from "@/data/tables";
import { Backload } from "./view";

export const metadata: Metadata = { title: "Backload" };
export default async function Page() {
  const s = await requireSession("Backload");
  return <Backload rows={await getBackloads(s.company.id)} />;
}
