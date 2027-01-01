"use client";
import Link from "next/link";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Empty, Head, Kpi, KV, PickRow, Pill, PopLink, useChoice, type Tone } from "@/components/ui";
import { dm, dMonthYear } from "@/lib/dates";
import { money, plural, total } from "@/lib/format";

type Row = ViewData<"budgets">["rows"][number];
const state = (b: Row): [Tone, string] => (b.closedAt ? ["grey", "Closed"] : b.pct >= 100 ? ["red", "Used up"] : b.pct >= 80 ? ["yellow", "Nearly used"] : ["green", "On track"]);
export function Budgets({ rows }: ViewData<"budgets">) {
  const { refs: { can, company }, act } = useLive(), [picked, pick] = useChoice<string>("id", ""), sel = rows.find((b) => String(b.id) === picked), toggle = (b: Row) => pick(b === sel ? "" : String(b.id)), open = rows.filter((b) => !b.closedAt), cur = open[0]?.currency ?? company.currencies[0];
  const sum = (k: "amount" | "spent") => total(open.map((b) => ({ minor: b[k], currency: b.currency })), cur, company.fxRate), list = [...open, ...rows.filter((b) => b.closedAt)];
  return <>
    <Top title="Budgets">{can.moneyFull && <PopLink m="budget" className="btn primary"><Icon name="plus" size={14} />Add budget</PopLink>}</Top>
    <section className="kpis"><Kpi label="Open budgets" value={open.length} /><Kpi label="Set aside" value={sum("amount")} /><Kpi label="Spent" value={sum("spent")} /><Kpi label="Nearly used or over" value={open.filter((b) => b.pct >= 80).length} bad={open.some((b) => b.pct >= 100)} /></section>
    <div className="split" style={{ borderTop: "1px solid var(--line)" }}>
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "30%" }}>Well or project</th><th style={{ width: "28%" }}>Used</th><th className="r" style={{ width: "15%" }}>Spent</th><th className="r" style={{ width: "15%" }}>Budget</th><th className="r" style={{ width: "12%" }}>Status</th></tr></thead>
        <tbody>{list.map((b) => <PickRow key={b.id} on={b === sel} onPick={() => toggle(b)}><th className="t"><button className="row-btn" aria-pressed={b === sel} onClick={() => toggle(b)}>{b.name}</button><span className="s">{b.what === "well" ? "Well" : "Project"}, from {dm(b.startOn)}{b.endOn ? ` to ${dm(b.endOn)}` : ""}</span><span className="ph">{b.pct}% of {money(b.amount, b.currency)}</span></th>
          <td><div style={{ display: "flex", alignItems: "center", gap: 10 }}><div className="bar thin grow"><div className={b.pct >= 100 ? "red" : b.pct >= 80 ? "yellow" : undefined} style={{ width: `${Math.min(100, b.pct)}%` }} /></div><span className="m" style={{ width: 40 }}>{b.pct}%</span></div></td><td className="r v1"><b>{money(b.spent, b.currency)}</b></td><td className="r m">{money(b.amount, b.currency)}</td><td className="r v2"><Pill tone={state(b)[0]}>{state(b)[1]}</Pill></td></PickRow>)}</tbody></table></div>
        : <Empty icon="target" title="No budgets yet">{can.moneyFull && <>Put hires and bills on a well or project, and hear at 80% that it is running out.<div><PopLink m="budget" className="btn primary">Add budget</PopLink></div></>}</Empty>}</div>
      {sel && <Panel name={sel.name} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b>{sel.name}</b><div className="s">{sel.what === "well" ? "Well" : "Project"}</div></div><Pill tone={state(sel)[0]}>{state(sel)[1]}</Pill></div></section>
        <section><div className="between"><span className="big">{money(sel.spent, sel.currency)}</span><span className="m">of {money(sel.amount, sel.currency)}</span></div><div className="bar" style={{ marginTop: 10 }}><div className={sel.pct >= 100 ? "red" : sel.pct >= 80 ? "yellow" : undefined} style={{ width: `${Math.min(100, sel.pct)}%` }} /></div>
          {can.moneyFull && <div className="acts">{sel.closedAt ? <button className="btn" onClick={() => void act("budget.close", { id: sel.id, back: true }, { done: "Budget opened again" })}>Open again</button> : <><PopLink m="budget" id={sel.id} className="btn">Change</PopLink><PopLink m="close-budget" id={sel.id} className="btn">Close</PopLink></>}</div>}</section>
        <section><KV k="From">{dMonthYear(sel.startOn)}</KV>{sel.endOn && <KV k="Until">{dMonthYear(sel.endOn)}</KV>}<KV k="Left">{money(sel.amount - sel.spent, sel.currency)}</KV><KV k="Other bills on it">{plural(sel.bills, "bill")}</KV></section>
        <section><Head title="Hires on it" />{sel.items.map((r) => <KV key={r.id} k={<Link href={`/rentals?id=${r.id}`}>{r.name}</Link>}>{money(r.cost, r.currency)}</KV>)}{!sel.items.length && <p className="m">Pick this budget when you add a hire.</p>}
          {sel.items.some((r) => r.currency !== sel.currency) && <p className="s" style={{ marginTop: 6 }}>Other currencies are changed at today&apos;s rate, so the total is an estimate.</p>}</section>
      </Panel>}
    </div>
  </>;
}
