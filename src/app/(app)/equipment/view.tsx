"use client";
import Link from "next/link";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { useRefs } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Empty, Find, Head, I, Kpi, KV, LinkBtn, Log, matches, PickRow, Pill, PopLink, Tabs, useChoice, type Tone } from "@/components/ui";
import { daysBetween, dm, dmy } from "@/lib/dates";
import { money, plural } from "@/lib/format";

type Row = ViewData<"equipment">["rows"][number];
const papers = (e: Row, today: string): { tone: Tone; label: string } | null => {
  const all = ([["Certificate", e.certificateOn], ["Inspection", e.inspectDueOn], ["Service", e.serviceDueOn]] as const).flatMap(([what, d]) => (d ? [{ what, left: daysBetween(today, d) }] : [])).sort((a, b) => a.left - b.left)[0];
  return all && all.left <= 30 ? { tone: all.left < 0 ? "red" : "yellow", label: all.left < 0 ? `${all.what} overdue` : `${all.what} in ${plural(all.left, "day")}` } : null;
};
export function EquipmentPage({ rows }: ViewData<"equipment">) {
  const { today, can } = useRefs(), [tab, setTab] = useChoice<"all" | "out" | "base" | "due" | "gone">("tab", "all"), [picked, pick] = useChoice<string>("id", ""), [find, setFind] = useState("");
  const live = rows.filter((e) => !e.retiredAt), sets = { all: live, out: live.filter((e) => e.out), base: live.filter((e) => !e.out), due: live.filter((e) => papers(e, today)), gone: rows.filter((e) => e.retiredAt) };
  const list = sets[tab].filter((e) => matches(find, e.name, e.code, e.serial, e.category, e.place, e.out?.who)), sel = rows.find((e) => String(e.id) === picked), days = live.reduce((n, e) => n + e.use.whole, 0);
  const toggle = (e: Row) => pick(e === sel ? "" : String(e.id));
  return <>
    <Top title="Equipment">{rows.length > 0 && <LinkBtn href="/labels?kind=equipment" className="wide-only">QR labels</LinkBtn>}{can.rentals && <PopLink m="equipment" className="btn primary"><Icon name="plus" size={14} />Add equipment</PopLink>}</Top>
    <section className="kpis">
      <Kpi label="Items" value={live.length} /><Kpi label="Out on hire" value={sets.out.length} note={live.length ? `${Math.round((sets.out.length / live.length) * 100)}%` : ""} /><Kpi label="Days earning" value={days ? `${Math.round((live.reduce((n, e) => n + e.use.earning, 0) / days) * 100)}%` : "0%"} note="last 90 days" /><Kpi label="Papers or service due" value={sets.due.length} bad={sets.due.some((e) => papers(e, today)?.tone === "red")} />
    </section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["all", "All", live.length], ["out", "Out", sets.out.length], ["base", "At base", sets.base.length], ["due", "Due", sets.due.length], ...(sets.gone.length ? [["gone", "Not in use", sets.gone.length] as ["gone", string, number]] : [])]}><Find label="Name, serial, client" value={find} onChange={setFind} /></Tabs>
    <div className="split">
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "32%" }}>Item</th><th style={{ width: "24%" }}>Where</th><th className="r" style={{ width: "14%" }}>Day rate</th><th style={{ width: "16%", paddingLeft: 24 }}>Days earning</th><th className="r" style={{ width: "14%" }}>Status</th></tr></thead>
        <tbody>{list.map((e) => { const due = papers(e, today); return (
          <PickRow key={e.id} on={e === sel} onPick={() => toggle(e)}><th className="t"><button className="row-btn" aria-pressed={e === sel} onClick={() => toggle(e)}>{e.name}</button><span className="s wide-only">{[e.code, e.serial].filter(Boolean).join(", ")}</span><span className="ph">{e.out ? `${e.out.who}, until ${dm(e.out.endOn)}` : e.place || "At base"}</span></th>
            <td>{e.out ? <><span>{e.out.who}</span><span className="s">Until {dm(e.out.endOn)}</span></> : e.place || "At base"}</td><td className="r v1"><b>{money(e.dayRate, e.currency)}</b></td><td style={{ paddingLeft: 24 }}><div style={{ display: "flex", alignItems: "center", gap: 8 }}><div className="bar thin grow"><div style={{ width: `${e.use.pct}%` }} /></div><span className="m" style={{ width: 34 }}>{e.use.pct}%</span></div></td>
            <td className="r v2"><Pill tone={e.retiredAt ? "grey" : due?.tone ?? (e.out ? "green" : "blue")}>{e.retiredAt ? "Not in use" : due?.label ?? (e.out ? "On hire" : e.next ? `Booked ${dm(e.next.startOn)}` : "Free")}</Pill></td></PickRow>); })}</tbody></table></div>
        : <Empty icon="tool" title={find ? `Nothing matches "${find}"` : rows.length ? "Nothing here" : "No equipment yet"}>{!rows.length && can.rentals && <>Add what you hire out, with its day rate and papers.<div><PopLink m="equipment" className="btn primary">Add equipment</PopLink></div></>}</Empty>}</div>
      {sel && <Panel name={sel.name} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b>{sel.name}</b><div className="s">{[sel.code, sel.category].filter(Boolean).join(", ")}</div></div><Pill tone={sel.retiredAt ? "grey" : sel.out ? "green" : "blue"}>{sel.retiredAt ? "Not in use" : sel.out ? "On hire" : "Free"}</Pill></div></section>
        <section><div className="between"><span className="big">{money(sel.dayRate, sel.currency)}</span><span className="m">a day</span></div>
          <div className="s" style={{ marginBottom: 10 }}>{sel.use.earning} of the last {plural(sel.use.whole, "day")} on hire{can.seeMoney && sel.use.income ? `, earned ${money(sel.use.income, sel.currency)}` : ""}</div>
          <div className="split-bar"><div style={{ flex: Math.max(.01, sel.use.earning) }} /><div style={{ flex: Math.max(.01, sel.use.idle), background: "var(--track)" }} /></div>
          <div className="acts">{can.rentals && !sel.retiredAt && !sel.out && <PopLink m="add-rental" to="equipment" id={sel.id} className="btn primary">Put it on hire</PopLink>}{can.rentals && <PopLink m="equipment" id={sel.id} className="btn">Change</PopLink>}</div></section>
        {(sel.out || sel.next) && <section>{sel.out && <KV k="Out with"><Link href={`/rentals?id=${sel.out.id}`}>{sel.out.who}</Link></KV>}{sel.out && <KV k="Until">{dmy(sel.out.endOn)}</KV>}{sel.next && <KV k="Booked next"><Link href={`/rentals?tab=planned&id=${sel.next.id}`}>{sel.next.who}, {dm(sel.next.startOn)}</Link></KV>}</section>}
        <section><Head title="Details" />{sel.standbyRate !== null && <KV k="Standby rate">{money(sel.standbyRate, sel.currency)}</KV>}{sel.serial && <KV k="Serial">{sel.serial}</KV>}<KV k="Kept at">{sel.place || "Base"}</KV>
          {([["Certificate until", sel.certificateOn], ["Next inspection", sel.inspectDueOn], ["Next service", sel.serviceDueOn]] as const).map(([k, d]) => d && <KV key={k} k={k}><span className={d < today ? "red" : undefined}>{dmy(d)}</span></KV>)}{sel.boughtOn && <KV k="Bought">{dmy(sel.boughtOn)}</KV>}{sel.price !== null && can.seeMoney && <KV k="It cost">{money(sel.price, sel.currency)}</KV>}{sel.note && <p className="note" style={{ marginTop: 10 }}>{sel.note}</p>}</section>
        <section><Head title="Files"><PopLink m="upload" to={`equipment:${sel.id}`}>Add</PopLink></Head>{sel.files.map((f) => <Link key={f.id} href={`/files/${f.id}`} className="file-row"><I name="file" /><span className="grow">{f.name}</span></Link>)}{!sel.files.length && <p className="m">No files yet.</p>}</section>
        <section><Head title="Hires">{can.full && !sel.out && <PopLink m="retire" id={sel.id} to={sel.retiredAt ? "back" : undefined}>{sel.retiredAt ? "Use it again" : "Take out of use"}</PopLink>}</Head>{sel.past.map((h) => <Log key={h.id} when={dm(h.startOn)}>{h.who}, until {dm(h.endOn)}</Log>)}{!sel.past.length && <p className="m">Never on hire yet.</p>}</section>
      </Panel>}
    </div>
  </>;
}
