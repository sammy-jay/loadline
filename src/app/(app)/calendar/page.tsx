import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { loadEvents } from "@/data/events";
import { getAgo, getBackloads, getRentals } from "@/data/tables";
import { Calendar } from "./view";

export const metadata: Metadata = { title: "Calendar" };
export default async function Page() {
  const s = await requireSession();
  const id = s.company.id, on = today(), see = (x: Parameters<typeof can>[1]) => can(s.user.role, x, "View");
  const [events, ago, backloads, rentals] = await Promise.all([loadEvents(s), getAgo(id, s.company.agoMinimum), getBackloads(id), getRentals(id)]);
  const a = see("AGO tracker") ? ago.find((x) => x.tanks.length) : undefined;
  return <Calendar events={events}
    ago={a ? { site: a.site.name, litres: a.litres, capacity: a.capacity, days: a.days.map(({ on, opening, received, used, closing }) => ({ on, opening, received, used, closing })), forecast: a.forecast } : null}
    units={see("Backload") ? backloads.map((b) => ({ on: b.sailOn, n: b.lines.length, gone: b.sailOn <= on })) : null}
    routes={backloads.map((b) => [b.id, `${b.from.name} to ${b.to.port.split(" ")[0]}`])}
    rentals={see("Rentals") ? rentals.filter((r) => !r.returnedOn).map((r) => ({ id: r.id, name: r.name, shortName: r.shortName, startOn: r.startOn, endOn: r.endOn })) : []} />;
}
