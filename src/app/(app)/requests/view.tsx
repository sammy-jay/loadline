"use client";
import Link from "next/link";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { useRefs } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Empty, Find, Head, Kpi, KV, matches, PickRow, Pill, PopLink, Tabs, useChoice, type Tone } from "@/components/ui";
import { dm, dMonthYear, local } from "@/lib/dates";
import { money, num, plural, total } from "@/lib/format";

type Row = ViewData<"requests">["rows"][number];
const STATE: Record<Row["status"], [Tone, string]> = { open: ["yellow", "Waiting"], approved: ["blue", "Approved"], declined: ["red", "Declined"], done: ["green", "Done"], withdrawn: ["grey", "Taken back"] };
export function Requests({ rows }: ViewData<"requests">) {
  const { can, company, user } = useRefs(), [tab, setTab] = useChoice<"open" | "approved" | "all">("tab", "open"), [picked, pick] = useChoice<string>("id", ""), [find, setFind] = useState("");
  const open = rows.filter((q) => q.status === "open"), yes = rows.filter((q) => q.status === "approved"), sets = { open, approved: yes, all: rows }, sel = rows.find((q) => String(q.id) === picked), list = sets[tab].filter((q) => matches(find, q.title, q.number, q.by, q.site)), toggle = (q: Row) => pick(q === sel ? "" : String(q.id));
  const sum = (x: Row[]) => total(x.map((q) => ({ minor: q.cost, currency: q.currency })), company.currencies[0], company.fxRate), many = (q: Row) => `${num(q.quantity, 2)} ${q.unit}`;
  return <>
    <Top title="Requests">{can.requests && <PopLink m="add-request" className="btn primary"><Icon name="plus" size={14} />Ask for something</PopLink>}</Top>
    <section className="kpis"><Kpi label="Waiting for a decision" value={open.length} /><Kpi label="Worth about" value={sum(open)} /><Kpi label="Approved, not done" value={yes.length} /><Kpi label="Worth about" value={sum(yes)} /></section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["open", "Waiting", open.length], ["approved", "Approved", yes.length], ["all", "All", rows.length]]}><Find label="What, who, site" value={find} onChange={setFind} /></Tabs>
    <div className="split">
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "36%" }}>What</th><th style={{ width: "18%" }}>Site</th><th style={{ width: "14%" }}>Needed on</th><th style={{ width: "12%" }}>Asked by</th><th className="r" style={{ width: "10%" }}>About</th><th className="r" style={{ width: "10%" }}>Status</th></tr></thead>
        <tbody>{list.map((q) => <PickRow key={q.id} on={q === sel} onPick={() => toggle(q)}><th className="t"><button className="row-btn" aria-pressed={q === sel} onClick={() => toggle(q)}>{q.title}</button><span className="s">{q.number}, {q.what === "hire" ? "hire" : "buy"} {many(q)}</span><span className="ph">{q.site}, needed {dm(q.neededOn)}</span></th><td>{q.site}</td><td>{dm(q.neededOn)}</td><td>{q.by}</td><td className="r v1"><b>{q.cost ? money(q.cost, q.currency) : ""}</b></td><td className="r v2"><Pill tone={STATE[q.status][0]}>{STATE[q.status][1]}</Pill></td></PickRow>)}</tbody></table></div>
        : <Empty icon="inbox" title={find ? `Nothing matches "${find}"` : rows.length ? "Nothing here" : "No requests yet"}>{!rows.length && can.requests && <>Someone on site asks, and a manager approves before money is spent.<div><PopLink m="add-request" className="btn primary">Ask for something</PopLink></div></>}</Empty>}</div>
      {sel && <Panel name={sel.title} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b>{sel.title}</b><div className="s">{sel.number}, {sel.by}</div></div><Pill tone={STATE[sel.status][0]}>{STATE[sel.status][1]}</Pill></div></section>
        <section>{sel.cost > 0 && <div className="big">{money(sel.cost, sel.currency)}</div>}{sel.reason && <p className="wrap" style={{ whiteSpace: "pre-line" }}>{sel.reason}</p>}
          {sel.status === "open" && (sel.byId === user.id ? <><p className="s" style={{ marginTop: 8 }}>Someone else has to decide on your own request.</p>{can.requests && <div className="acts"><PopLink m="withdraw-request" id={sel.id} className="btn">Take it back</PopLink></div>}</> : can.approve && <div className="acts"><PopLink m="decide" id={sel.id} className="btn primary">Decide</PopLink></div>)}
          {sel.status === "approved" && <div className="acts">{sel.what === "hire" && can.rentals && <PopLink m="add-rental" to="request" id={sel.id} className="btn primary">Make the hire</PopLink>}{can.approve && <PopLink m="finish-request" id={sel.id} className="btn">{sel.what === "buy" ? "It was bought" : "Settled another way"}</PopLink>}</div>}</section>
        {sel.here.length > 0 && <section><Head title="You may already have it" />{sel.here.map((x) => <KV key={x.id} k={<Link href={`/inventory?id=${x.id}`}>{x.name}</Link>}>{num(x.onHand)} {x.unit}, {x.site}</KV>)}</section>}
        <section><KV k="They want to">{sel.what === "hire" ? "Hire it" : "Buy it"}</KV><KV k="How many">{many(sel)}</KV><KV k="Site">{sel.site}</KV><KV k="Needed on">{dMonthYear(sel.neededOn)}</KV>{sel.days && <KV k="For">{plural(sel.days, "day")}</KV>}{sel.budget && <KV k="Budget">{sel.budget}</KV>}<KV k="Asked on">{dMonthYear(local(sel.at).date)}</KV>{sel.decidedBy && <KV k={sel.status === "declined" ? "Declined by" : "Approved by"}>{sel.decidedBy}</KV>}{sel.rentalId && <KV k="Hire"><Link href={`/rentals?id=${sel.rentalId}`}>Open</Link></KV>}{sel.answer && <p className="note" style={{ marginTop: 10 }}>{sel.answer}</p>}</section>
      </Panel>}
    </div>
  </>;
}
