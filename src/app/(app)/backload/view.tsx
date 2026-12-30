"use client";
import Link from "next/link";
import { useState } from "react";
import type { BackloadRow } from "@/data/tables";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Panel } from "@/components/panel";
import { byReason, Step, steps } from "@/components/steps";
import { Top } from "@/components/top";
import { Empty, Find, Head, Kpi, KV, LinkBtn, matches, PickRow, Pill, PopLink, Tabs, useChoice, type Tone } from "@/components/ui";
import { voyage } from "@/lib/calc";
import { dayOrToday, dm, local, monthStart, wdm } from "@/lib/dates";
import { firstWord, plural, tonnes } from "@/lib/format";

export const LOAD: Record<BackloadRow["status"], [string, Tone]> = { packing: ["Packing", "grey"], checked: ["Checked", "blue"], loaded: ["Loaded", "blue"], sailing: ["Sailing", "blue"], received: ["Received", "green"] };
type Tab = "all" | "packing" | "sailing" | "received";

export function Backload({ rows }: { rows: BackloadRow[] }) {
  const { refs: { today, can }, clock } = useLive();
  const [tab, setTab] = useChoice<Tab>("tab", "all");
  const [picked, pick] = useChoice<string>("id", "");
  const [find, setFind] = useState("");
  const sailing = rows.filter((b) => b.status === "sailing"), getting = rows.filter((b) => b.status !== "sailing" && b.status !== "received"), back = rows.filter((b) => b.status === "received");
  const due = sailing.filter((b) => b.dueAt && local(b.dueAt).date <= today), next = getting.filter((b) => b.sailOn >= today).at(-1);
  const list = { all: rows, packing: getting, sailing, received: back }[tab].filter((b) => matches(find, b.number, b.vessel, b.waybill, ...b.lines.flatMap((l) => [l.unitNo, l.contents, l.owner])));
  const sel = list.find((b) => String(b.id) === picked);
  const toggle = (b: BackloadRow) => pick(b === sel ? "" : String(b.id));
  const sent = rows.filter((b) => b.status === "sailing" || b.status === "received").slice(0, 6).reverse(), most = Math.max(1, ...sent.map((b) => b.kg));
  return <>
    <Top title="Backload">{can.backload && <PopLink m="new-manifest" className="btn primary"><Icon name="plus" size={14} />New manifest</PopLink>}</Top>
    <section className="kpis">
      <Kpi label="At sea" value={sailing.length} note={sailing.length === 1 ? "load" : "loads"} />
      <Kpi label="Due today" value={tonnes(due.reduce((n, b) => n + b.kg, 0))} note={plural(due.reduce((n, b) => n + b.lines.length, 0), "unit")} />
      <Kpi label="Next sailing" value={next ? wdm(next.sailOn) : "None planned"} note={next?.number} />
      <Kpi label="Units this month" value={rows.filter((b) => monthStart(b.sailOn) === monthStart(today)).reduce((n, b) => n + b.lines.length, 0)} />
    </section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["all", "All", rows.length], ["packing", "Packing", getting.length], ["sailing", "Sailing", sailing.length], ["received", "Received", back.length]]}><Find label="Item, unit, serial, waybill" value={find} onChange={setFind} width={220} /></Tabs>
    <div className="split">
      <div className="main">
        {list.length ? <div className="scroll"><table className="tbl wide two-line rows">
          <thead><tr>{([["Manifest", 32], ["Date", 18], ["Units", 12, 1], ["Weight", 14, 1], ["Status", 24, 1]] as [string, number, number?][]).map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>
          <tbody>{list.map((b) => <PickRow key={b.id} on={b === sel} onPick={() => toggle(b)}>
            <th className="t"><button className="row-btn" aria-pressed={b === sel} onClick={() => toggle(b)}>{b.number}</button><span className="s">{b.vessel}</span><span className="ph">{dayOrToday(b.sailOn, today)}, {plural(b.lines.length, "unit")}</span></th><td>{dayOrToday(b.sailOn, today)}</td><td className="r">{b.lines.length}</td><td className="r v1">{tonnes(b.kg)}</td>
            <td className="r v2"><Pill tone={LOAD[b.status][1]}>{LOAD[b.status][0]}</Pill></td></PickRow>)}</tbody></table></div>
          : <Empty icon="ship" title={find ? `Nothing matches "${find}"` : rows.length ? "No loads here" : "No backloads yet"}>{!rows.length && can.backload && <>Start a manifest and add units as they are packed.<div><PopLink m="new-manifest" className="btn primary">New manifest</PopLink></div></>}</Empty>}
        {sent.length > 0 && <section className="sec"><Head title="Weight sent back, tonnes" />
          <div className="sent">{sent.map((b) => <div key={b.id}><b className="b">{tonnes(b.kg)}</b><i className={b.status === "sailing" ? "now" : undefined} style={{ height: Math.round((b.kg / most) * 176) }} /><span className="s">{dm(b.sailOn)}</span></div>)}</div></section>}
      </div>
      {sel && <Panel name={sel.number} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b>{sel.number}</b><div className="s">{[sel.vessel, sel.waybill].filter(Boolean).join(", ")}</div></div><Pill tone={LOAD[sel.status][1]}>{LOAD[sel.status][0]}</Pill></div></section>
        <section>
          <div className="between b"><span>{sel.from.name}</span><span>{sel.to.port}</span></div>
          <div className="bar" style={{ margin: "8px 0 5px" }}><div style={{ width: `${sel.status === "received" ? 100 : sel.status === "sailing" ? Math.round(voyage(new Date(sel.departedAt!), new Date(sel.dueAt!), clock()) * 100) : 0}%` }} /></div>
          <div className="between s"><span>{sel.departedAt ? `Left ${stamp(sel.departedAt, today)}` : `Sails ${wdm(sel.sailOn)}`}</span><span>{sel.receivedAt ? `Received ${stamp(sel.receivedAt, today)}` : sel.dueAt ? `Due ${stamp(sel.dueAt, today)}` : ""}</span></div>
          <div className="acts">{can.sign && sel.status === "sailing" && <PopLink m="receive" id={sel.id} className="btn primary">Receive at {firstWord(sel.to.port)}</PopLink>}
            {can.sign && sel.status === "packing" && <PopLink m="add-unit" id={sel.id} className="btn primary">Add a unit</PopLink>}{can.sign && sel.status === "checked" && <PopLink m="loaded" id={sel.id} className="btn primary">Mark as loaded</PopLink>}{can.sign && sel.status === "loaded" && <PopLink m="sail" id={sel.id} className="btn primary">Sign and sail</PopLink>}
            <LinkBtn href={`/backload/${sel.id}`}>Open manifest</LinkBtn></div>
        </section>
        <section><Head title={`${plural(sel.lines.length, "unit")}, ${tonnes(sel.kg)}`} />{byReason(sel.lines).map((r) => <KV key={r.reason} k={<><span className={`dot ${r.tone}`} />{r.reason}</>}>{r.text}</KV>)}</section>
        <section><Head title="Progress" />{steps(sel).map((x) => <div key={x.name} className="step-row"><Step done={x.done} now={x.now} /><b className="grow">{x.name}</b><span className="s">{x.now && (sel.status === "sailing" || sel.status === "packing") ? "Now" : x.by}</span></div>)}</section>
      </Panel>}
    </div>
  </>;
}
const stamp = (at: Date | string, today: string) => { const x = local(at); return x.date === today ? x.time : `${dm(x.date)}, ${x.time}`; };
