import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getAgo, getAgoServices, getAgoUses, getTanks } from "@/data/tables";
import { Ago } from "./view";

export const metadata: Metadata = { title: "AGO tracker" };
export default async function Page() {
  const s = await requireSession("AGO tracker");
  const [sites, tanks, services, uses] = await Promise.all([getAgo(s.company.id, s.company.agoMinimum), getTanks(s.company.id), getAgoServices(s.company.id), getAgoUses(s.company.id)]);
  const dips = sites[0]?.dips ?? [];
  return <Ago sites={sites.map(({ dips: _, ...x }) => ({ ...x, uses: uses.filter((u) => u.siteId === x.site.id).map(({ siteId: __, ...u }) => u) }))} dips={dips} services={services}
    tanks={tanks.map((x) => { const d = dips.find((y) => y.tankId === x.id); return { id: x.id, siteId: x.siteId, capacity: x.capacity, name: x.name, litres: x.litres, dip: d ? { on: d.on, litres: d.litres, records: d.records } : null }; })} />;
}
