"use client";
import Link from "next/link";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Empty, Find, Head, Kpi, KV, matches, PickRow, Pill, PopLink, Tabs, useChoice, type Tone } from "@/components/ui";
import { dm, dMonthYear, local } from "@/lib/dates";
import { money, plural, total } from "@/lib/format";

type Row = ViewData<"quotes">["rows"][number];
export function Quotes({ rows }: ViewData<"quotes">) {
  const { refs: { can, company, today }, act } = useLive(), [tab, setTab] = useChoice<"all" | "draft" | "sent" | "accepted" | "declined">("tab", "all"), [picked, pick] = useChoice<string>("id", ""), [find, setFind] = useState(""), [busy, setBusy] = useState(false);
  const state = (q: Row): { tone: Tone; label: string } => (q.status === "draft" ? { tone: "grey", label: "Draft" } : q.status === "accepted" ? { tone: "green", label: q.hires.length ? "On hire" : "Accepted" } : q.status === "declined" ? { tone: "red", label: "Declined" } : q.validUntil < today ? { tone: "yellow", label: "Ran out" } : { tone: "blue", label: "Sent" });
  const by = (k: Row["status"]) => rows.filter((q) => q.status === k), list = (tab === "all" ? rows : by(tab)).filter((q) => matches(find, q.number, q.client, q.title)), sel = rows.find((q) => String(q.id) === picked), toggle = (q: Row) => pick(q === sel ? "" : String(q.id));
  const sum = (x: Row[]) => total(x.map((q) => ({ minor: q.total, currency: q.currency })), company.currencies[0], company.fxRate), answered = by("accepted").length + by("declined").length;
  const decide = async (accepted: boolean) => { setBusy(true); await act("quote.decide", { id: sel!.id, accepted }, { done: accepted ? "Marked as accepted" : "Marked as declined" }); setBusy(false); };
  return <>
    <Top title="Quotes">{can.money && <PopLink m="quote" className="btn primary"><Icon name="plus" size={14} />New quote</PopLink>}</Top>
    <section className="kpis"><Kpi label="Waiting for an answer" value={by("sent").length} /><Kpi label="Worth" value={sum(by("sent"))} /><Kpi label="Accepted" value={sum(by("accepted"))} /><Kpi label="Accepted of answered" value={answered ? `${Math.round((by("accepted").length / answered) * 100)}%` : "None yet"} /></section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["all", "All", rows.length], ["draft", "Drafts", by("draft").length], ["sent", "Sent", by("sent").length], ["accepted", "Accepted", by("accepted").length], ["declined", "Declined", by("declined").length]]}><Find label="Number, client, title" value={find} onChange={setFind} /></Tabs>
    <div className="split">
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "38%" }}>Quote</th><th style={{ width: "24%" }}>Client</th><th style={{ width: "12%" }}>Valid until</th><th className="r" style={{ width: "14%" }}>Total</th><th className="r" style={{ width: "12%" }}>Status</th></tr></thead>
        <tbody>{list.map((q) => <PickRow key={q.id} on={q === sel} onPick={() => toggle(q)}><th className="t"><button className="row-btn" aria-pressed={q === sel} onClick={() => toggle(q)}>{q.title}</button><span className="s">{q.number}</span><span className="ph">{q.client}, until {dm(q.validUntil)}</span></th><td>{q.client}</td><td>{dm(q.validUntil)}</td><td className="r v1"><b>{money(q.total, q.currency)}</b></td><td className="r v2"><Pill tone={state(q).tone}>{state(q).label}</Pill></td></PickRow>)}</tbody></table></div>
        : <Empty icon="file" title={find ? `Nothing matches "${find}"` : rows.length ? "Nothing here" : "No quotes yet"}>{!rows.length && can.money && <>Send a price. Once it is accepted, it turns into hires with one click.<div><PopLink m="quote" className="btn primary">New quote</PopLink></div></>}</Empty>}</div>
      {sel && <Panel name={sel.number} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b>{sel.title}</b><div className="s">{sel.number}, {sel.client}</div></div><Pill tone={state(sel).tone}>{state(sel).label}</Pill></div></section>
        <section><div className="big">{money(sel.total, sel.currency)}</div><div className="s">{sel.decidedBy ? `${sel.status === "accepted" ? "Accepted" : "Declined"} by ${sel.decidedBy}${sel.decidedAt ? ` on ${dMonthYear(local(sel.decidedAt).date)}` : ""}` : `Valid until ${dMonthYear(sel.validUntil)}`}</div>
          <div className="acts">{can.money && sel.status === "draft" && <><PopLink m="send-quote" id={sel.id} className="btn primary">Send quote</PopLink><PopLink m="quote" id={sel.id} className="btn">Change</PopLink></>}{can.money && sel.status === "sent" && <><button className="btn" disabled={busy} onClick={() => void decide(true)}>They accepted</button><button className="btn" disabled={busy} onClick={() => void decide(false)}>They declined</button></>}{can.rentals && sel.status === "accepted" && !sel.hires.length && <PopLink m="quote-hire" id={sel.id} className="btn primary">Put it on hire</PopLink>}</div></section>
        <section><Head title="Lines" />{sel.lines.map((l, n) => <div key={n} className="entry"><div className="between"><b>{l.quantity > 1 ? `${l.quantity} x ` : ""}{l.text}</b><span>{money(l.days * l.dayRate * l.quantity, sel.currency)}</span></div><div className="s">{plural(l.days, "day")} at {money(l.dayRate, sel.currency)}</div></div>)}</section>
        <section><KV k="Starts on">{dMonthYear(sel.startOn)}</KV>{sel.sentAt && <KV k="Sent">{dMonthYear(local(sel.sentAt).date)}</KV>}<KV k="Made by">{sel.by}</KV>{sel.hires.map((h) => <KV key={h.id} k="Hire"><Link href={`/rentals?id=${h.id}`}>{h.code}</Link></KV>)}{sel.note && <p className="note" style={{ marginTop: 10, whiteSpace: "pre-line" }}>{sel.note}</p>}</section>
      </Panel>}
    </div>
  </>;
}
