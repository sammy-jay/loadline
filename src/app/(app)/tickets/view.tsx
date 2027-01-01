"use client";
import Link from "next/link";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { useRefs } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Empty, Find, Head, I, Kpi, KV, matches, PickRow, Pill, PopLink, Tabs, useChoice, type Tone } from "@/components/ui";
import { dm, dMonthYear, local } from "@/lib/dates";
import { money, num, total } from "@/lib/format";

type Row = ViewData<"tickets">["rows"][number];
const state = (t: Row): { tone: Tone; label: string } => (t.replacedBy ? { tone: "grey", label: "Replaced" } : t.status === "draft" ? { tone: "yellow", label: "Not signed" } : t.billed ? { tone: "green", label: "Billed" } : { tone: "blue", label: "Signed" });
export function Tickets({ rows }: ViewData<"tickets">) {
  const { can, company } = useRefs(), [tab, setTab] = useChoice<"all" | "draft" | "open" | "billed">("tab", "all"), [picked, pick] = useChoice<string>("id", ""), [find, setFind] = useState("");
  const live = rows.filter((t) => !t.replacedBy), sets = { all: rows, draft: live.filter((t) => t.status === "draft"), open: live.filter((t) => t.status === "signed" && !t.billed), billed: live.filter((t) => t.billed) };
  const list = sets[tab].filter((t) => matches(find, t.number, t.client, t.work, t.site, ...t.people)), sel = rows.find((t) => String(t.id) === picked), toggle = (t: Row) => pick(t === sel ? "" : String(t.id));
  const sum = (x: Row[]) => total(x.map((t) => ({ minor: t.amount, currency: t.currency })), company.currencies[0], company.fxRate);
  return <>
    <Top title="Job tickets">{can.tickets && <PopLink m="ticket" className="btn primary"><Icon name="plus" size={14} />New ticket</PopLink>}</Top>
    <section className="kpis"><Kpi label="To be signed" value={sets.draft.length} /><Kpi label="Signed, not billed" value={sets.open.length} bad={sets.open.length > 0} />{can.seeMoney && <><Kpi label="Worth" value={sum(sets.open)} /><Kpi label="Billed" value={sum(sets.billed)} /></>}</section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["all", "All", rows.length], ["draft", "To be signed", sets.draft.length], ["open", "Not billed", sets.open.length], ["billed", "Billed", sets.billed.length]]}><Find label="Number, client, work" value={find} onChange={setFind} /></Tabs>
    <div className="split">
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "44%" }}>Work</th><th style={{ width: "22%" }}>Client</th><th style={{ width: "10%" }}>Day</th>{can.seeMoney && <th className="r" style={{ width: "12%" }}>Amount</th>}<th className="r" style={{ width: "12%" }}>Status</th></tr></thead>
        <tbody>{list.map((t) => <PickRow key={t.id} on={t === sel} onPick={() => toggle(t)}><th className="t"><button className="row-btn" aria-pressed={t === sel} onClick={() => toggle(t)}>{t.work.length > 90 ? `${t.work.slice(0, 88)}…` : t.work}</button><span className="s">{[t.number, t.site].filter(Boolean).join(", ")}</span><span className="ph">{t.client}, {dm(t.on)}</span></th><td>{t.client}</td><td>{dm(t.on)}</td>{can.seeMoney && <td className="r v1"><b>{t.amount ? money(t.amount, t.currency) : ""}</b></td>}<td className="r v2"><Pill tone={state(t).tone}>{state(t).label}</Pill></td></PickRow>)}</tbody></table></div>
        : <Empty icon="pen" title={find ? `Nothing matches "${find}"` : rows.length ? "Nothing here" : "No job tickets yet"}>{!rows.length && can.tickets && <>Write down a job and let the client sign on the screen.<div><PopLink m="ticket" className="btn primary">New ticket</PopLink></div></>}</Empty>}</div>
      {sel && <Panel name={sel.number} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b>{sel.number}</b><div className="s">{sel.client}, {dMonthYear(sel.on)}</div></div><Pill tone={state(sel).tone}>{state(sel).label}</Pill></div></section>
        <section><p className="wrap" style={{ whiteSpace: "pre-line" }}>{sel.work}</p>
          {can.tickets && !sel.replacedBy && <div className="acts">{sel.status === "draft" ? <><PopLink m="sign-ticket" id={sel.id} className="btn primary">Get it signed</PopLink><PopLink m="ticket" id={sel.id} className="btn">Change</PopLink></> : !sel.billed && <PopLink m="correct-ticket" id={sel.id} className="btn">Correct it</PopLink>}{sel.status === "signed" && !sel.billed && can.money && <PopLink m="bill" id={sel.contractorId} className="btn primary">Bill it</PopLink>}</div>}</section>
        <section>{sel.site && <KV k="Where">{sel.site}</KV>}{sel.people.length > 0 && <KV k="People">{sel.people.join(", ")}</KV>}<KV k="Hours">{num(sel.hours, 1)}</KV>{can.seeMoney && <>{sel.hourRate > 0 && <KV k="Per hour">{money(sel.hourRate, sel.currency)}</KV>}{sel.extra > 0 && <KV k="Fixed amount">{money(sel.extra, sel.currency)}</KV>}<KV k="Comes to">{money(sel.amount, sel.currency)}</KV></>}{sel.hire && <KV k="Hire"><Link href={`/rentals?id=${sel.rentalId}`}>{sel.hire}</Link></KV>}</section>
        {sel.signature && <section><Head title="Signed" /><img className="ink" src={sel.signature.image} alt={`Signature of ${sel.signature.name}`} /><p className="s">{sel.signature.name}{sel.signature.role && `, ${sel.signature.role}`}, {dMonthYear(local(sel.signature.at).date)} at {local(sel.signature.at).time}{sel.signature.place && `, at ${sel.signature.place}`}</p></section>}
        <section><Head title="Files"><PopLink m="upload" to={`ticket:${sel.id}`}>Add</PopLink></Head>{sel.files.map((f) => <Link key={f.id} href={`/files/${f.id}`} className="file-row"><I name="file" /><span className="grow">{f.name}</span></Link>)}{!sel.files.length && <p className="m">No photos or files yet.</p>}
          {sel.status === "draft" && can.tickets && <div className="links"><PopLink m="drop-ticket" id={sel.id}>Remove this draft</PopLink></div>}</section>
      </Panel>}
    </div>
  </>;
}
