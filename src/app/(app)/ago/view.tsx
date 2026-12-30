"use client";
import { useState } from "react";
import type { AgoDip, AgoService, AgoSite } from "@/data/tables";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Kpi, PopLink, Seg, Tabs, useChoice } from "@/components/ui";
import { withWaitingUse, type AgoUse } from "@/lib/ago";
import { addDays, addMonths, daysBetween, monthName, monthStart, wdm } from "@/lib/dates";
import { litres, num, plural } from "@/lib/format";
import { OverTime } from "./over-time";
import { Sheet } from "./sheet";
import { Stock, type Tank } from "./stock";

export type Site = Omit<AgoSite, "dips"> & { uses: AgoUse[] };
type View = "sheet" | "time" | "tanks";

export function Ago({ sites, dips, tanks, services }: { sites: Site[]; dips: AgoDip[]; tanks: Tank[]; services: AgoService[] }) {
  const { refs: { today, can }, act, waiting } = useLive();
  const [where, setWhere] = useChoice<string>("site", String(sites[0]?.site.id ?? ""));
  const [view, setView] = useChoice<View>("view", "sheet");
  const [asked, setMonth] = useChoice<string>("month", today.slice(0, 7));
  const [busy, setBusy] = useState(false);
  const a = sites.find((x) => String(x.site.id) === where) ?? sites[0];
  if (!a?.tanks.length) return <><Top title="AGO tracker" /><Empty icon="fuel" title="No AGO tanks yet">Add the tanks at your field site. Then record what each service used at the end of every day.{can.ago && <div>{a ? <PopLink m="add-tank" className="btn primary">Add a tank</PopLink> : <PopLink m="add-site" className="btn primary">Add a field site</PopLink>}</div>}</Empty></>;

  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= today.slice(0, 7) ? asked : today.slice(0, 7), from = `${month}-01`;
  const { uses, used, pending } = withWaitingUse(a.site.id, services, a.uses, a.days, waiting);
  const end = month === today.slice(0, 7) ? today : addDays(addMonths(from, 1), -1);
  const days = Array.from({ length: daysBetween(from, end) + 1 }, (_, n) => addDays(from, n));
  const inMonth = uses.filter((u) => u.on >= from && u.on <= end);
  const shown = services.filter((s) => !s.hidden || inMonth.some((u) => u.serviceId === s.id));
  const cells = new Map(inMonth.map((u) => [`${u.on}:${u.serviceId}`, u]));
  const left = a.minimumOn ? daysBetween(today, a.minimumOn) : null;
  const open = a.deliveries.filter((d) => d.status === "short" || d.status === "queried").sort((x, z) => (x.status === z.status ? 0 : x.status === "short" ? -1 : 1))[0];
  const step = (n: number) => setMonth(addMonths(from, n).slice(0, 7));
  const todayDone = a.uses.some((u) => u.on === today) || [...pending].some((k) => k.startsWith(today));
  return <>
    <Top title="AGO tracker">
      {sites.length > 1 && <Seg label="Site" value={String(a.site.id)} onPick={setWhere} items={sites.map((s) => [String(s.site.id), s.site.name])} />}
      {can.ago && <><PopLink m="ago-in" className="btn">Record AGO in</PopLink><PopLink m="ago-log" id={a.site.id} className="btn primary">{!todayDone && <Icon name="plus" size={14} />}{todayDone ? "Edit today's use" : "Record today's use"}</PopLink></>}
    </Top>
    {open && <section className="strip" role="status">
      <span className="i dark-yellow"><Icon name="alert" /></span>
      <p><b>{open.status === "short" ? `${num(open.short)} L short on the last dip.` : `${num(open.short)} L queried with ${open.supplier}.`}</b> {open.supplier} billed {litres(open.litres)}{open.waybill ? ` on ${open.waybill}` : ""}. The tanks rose by {litres(open.litres - open.short)}.</p>
      {can.ago && <><button className="btn" disabled={busy} onClick={async () => { setBusy(true); await act("ago.accept", { id: open.id }, { done: "Difference accepted. The records now match the dip." }); setBusy(false); }}>Accept it</button><PopLink m="query" id={open.id} className="btn">{open.status === "short" ? "Query it" : "Ask again"}</PopLink></>}
    </section>}
    <section className="kpis">
      <Kpi label={`Left at ${a.site.name}`} value={litres(a.litres)} note={`${Math.round((a.litres / a.capacity) * 100)}% full`} />
      <Kpi label="Average use" value={litres(a.average)} note="a day, last 7 days" />
      <Kpi label="Reaches minimum" value={left === null ? "Not soon" : left <= 0 ? "Now" : wdm(a.minimumOn!)} bad={left !== null && left <= 7} note={left !== null && left > 0 ? `in ${plural(left, "day")}` : left === null ? (a.average ? "in the next 60 days" : "no use recorded") : "below it"} />
      <Kpi label={`Used in ${monthName(from)}`} value={litres(days.reduce((n, d) => n + (used.get(d) ?? 0), 0))} />
    </section>
    <Tabs value={view} onPick={setView} items={[["sheet", "Daily sheet"], ["time", "Over time"], ["tanks", "Tanks and deliveries"]]}>
      {view !== "tanks" && <div className="month-pick"><button className="btn square" aria-label="Month before" onClick={() => step(-1)}><Icon name="left" size={14} /></button><b aria-live="polite">{monthName(from)} {month.slice(0, 4)}</b><button className="btn square" aria-label="Month after" disabled={month >= today.slice(0, 7)} onClick={() => step(1)}><Icon name="right" size={14} /></button></div>}
      {view === "sheet" && <>{can.ago && <PopLink m="ago-services" className="btn">Edit services</PopLink>}<a className="btn" href={`/api/ago?site=${a.site.id}&month=${month}`} download><Icon name="download" size={14} />Excel</a></>}
    </Tabs>
    {view === "sheet" ? <Sheet key={`${a.site.id}:${month}`} siteId={a.site.id} days={days} services={shown} cells={cells} used={used} pending={pending} left={new Map(a.days.map((d) => [d.on, d.closing]))} />
      : view === "time" ? <OverTime days={days} services={shown} cells={cells} used={used} />
        : <Stock a={a} dips={dips} tanks={tanks} monthFrom={monthStart(today)} />}
  </>;
}
