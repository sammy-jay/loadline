"use client";
import Link from "next/link";
import { useState } from "react";
import type { ContractorRow } from "@/data/tables";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { CurrencySeg, Empty, Find, Head, I, Kpi, KV, LinkBtn, Log, matches, PickRow, Pill, PopLink, Tabs, useChoice } from "@/components/ui";
import { dueState } from "@/lib/calc";
import { duePill } from "@/lib/due";
import { addDays, dayOrToday, dm, dMonth, wdm } from "@/lib/dates";
import { convert, num, plural, show, total, type ShowIn } from "@/lib/format";

type Tab = "all" | "late" | "soon" | "settled";
export function ServiceCharges({ rows, papers }: { rows: ContractorRow[]; papers: [invoice: number, file: number][] }) {
  const { refs: { today, company, can }, act } = useLive();
  const [showIn, setShowIn] = useChoice<ShowIn>("money", "billed");
  const [tab, setTab] = useChoice<Tab>("tab", "all");
  const [picked, pick] = useChoice<string>("id", "");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const rate = company.fxRate, to = showIn === "NGN" ? "NGN" : "USD";
  const open = rows.flatMap((c) => c.invoices.filter((i) => i.balance > 0).map((i) => ({ ...i, c, state: dueState(i.balance, i.dueOn, today).key })));
  const sum = (x: typeof open) => total(x.map((i) => ({ minor: i.balance, currency: i.c.currency })), to, rate);
  const by = (k: string) => open.filter((i) => i.state === k);
  const state = (c: ContractorRow) => dueState(c.balance, c.next?.dueOn ?? null, today).key;
  const sets = { all: rows, late: rows.filter((c) => state(c) === "late"), soon: rows.filter((c) => state(c) === "soon"), settled: rows.filter((c) => state(c) === "settled") };
  const list = sets[tab].filter((c) => matches(find, c.name, c.contractNo, c.service));
  const sel = list.find((c) => String(c.id) === picked);
  const toggle = (c: ContractorRow) => pick(c === sel ? "" : String(c.id));
  const say = (c: ContractorRow, n: number) => show(n, c.currency, showIn, rate);
  const used = (c: ContractorRow) => (c.contractValue ? Math.round((c.certified / c.contractValue) * 100) : null);
  const bars = open.slice().sort((a, b) => a.dueOn.localeCompare(b.dueOn)).slice(0, 8), worth = (i: (typeof open)[number]) => convert(i.balance, i.c.currency, to, rate), most = Math.max(1, ...bars.map(worth));
  const late = sel?.next && state(sel) === "late" ? sel.next : null;
  const people = late?.remindedTo?.split(", ") ?? [];
  return <>
    <Top title="Service charges"><LinkBtn href="/reports/preview"><Icon name="chart" size={14} />Make a report</LinkBtn>{can.money && <PopLink m="payment" className="btn primary"><Icon name="plus" size={14} />Record payment</PopLink>}</Top>
    <section className="kpis">
      <Kpi label="Outstanding" value={sum(open)} note={`at ₦${num(rate, 2)} to $1`} />
      <Kpi label="Late" value={sum(by("late"))} bad={by("late").length > 0} note={plural(by("late").length, "invoice")} />
      <Kpi label="Due in 7 days" value={sum(by("soon"))} note={plural(by("soon").length, "invoice")} />
      <Kpi label="Due later" value={sum(by("later"))} note={plural(by("later").length, "invoice")} />
    </section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["all", "All", rows.length], ["late", "Late", sets.late.length], ["soon", "Due soon", sets.soon.length], ["settled", "Settled", sets.settled.length]]}><Find label="Contractor or contract" value={find} onChange={setFind} /><CurrencySeg value={showIn} onPick={setShowIn} /></Tabs>
    <div className="split">
      <div className="main">
        {list.length ? <div className="scroll"><table className="tbl wide two-line rows">
          <thead><tr>{([["Contractor", 30], ["Contract used", 20], ["Certified", 14, 1], ["Paid", 12, 1], ["Balance", 12, 1], ["Due", 12, 1]] as [string, number, number?][]).map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>
          <tbody>{list.map((c) => { const p = duePill(c.balance, c.next?.dueOn ?? null, today), u = used(c); return (
            <PickRow key={c.id} on={c === sel} onPick={() => toggle(c)}><th className="t"><button className="row-btn" aria-pressed={c === sel} onClick={() => toggle(c)}>{c.name}</button><span className="s">{c.contractNo}</span><span className="ph">{u === null ? `Certified ${say(c, c.certified)}` : `${u}% of the contract used`}</span></th>
              <td>{u === null ? <span className="m">No value set</span> : <div style={{ display: "flex", alignItems: "center", gap: 8 }}><div className="bar thin" style={{ width: 90 }}><div className={u > 100 ? "red" : undefined} style={{ width: `${Math.min(100, u)}%` }} /></div><span className="m">{u}%</span></div>}</td>
              <td className="r m">{say(c, c.certified)}</td><td className="r m">{say(c, c.paid)}</td><td className="r v1"><b>{say(c, c.balance)}</b></td><td className="r v2"><Pill tone={p.tone}>{p.label}</Pill></td></PickRow>); })}</tbody></table></div>
          : <Empty icon="receipt" title={find ? `Nothing matches "${find}"` : rows.length ? "Nobody here" : "No contractors yet"}>{!rows.length && can.money && <>Add a contractor, then the invoices they send.<div><PopLink m="add-contractor" className="btn primary">Add contractor</PopLink></div></>}</Empty>}
        {bars.length > 0 && <section className="sec"><Head title={`What falls due, in ${to === "USD" ? "dollars" : "naira"}`} />
          <div className="scroll"><div className="dues">{bars.map((i) => <div key={i.id}><b className="b">{show(i.balance, i.c.currency, to, rate)}</b><i className={i.state === "late" ? "red" : i.state === "soon" ? "yellow" : undefined} style={{ "--n": Math.round((worth(i) / most) * 100) } as never} /><span>{i.c.shortName}</span><span className="s">{wdm(i.dueOn)}</span></div>)}</div></div></section>}
      </div>
      {sel && <Panel name={sel.name} onClose={() => pick("")}>
        <section><div className="name-row"><div className="grow"><b><Link href={`/contractors/${sel.id}`} className="quiet">{sel.name}</Link></b><div className="s">{sel.contractNo}, {sel.service.charAt(0).toLowerCase() + sel.service.slice(1)}</div></div><Pill {...duePill(sel.balance, sel.next?.dueOn ?? null, today)}>{duePill(sel.balance, sel.next?.dueOn ?? null, today).label}</Pill></div></section>
        <section>
          <div className="big" style={{ letterSpacing: 0 }}>{say(sel, sel.balance)}</div>
          <div className="s between"><span>{!sel.next ? "Nothing is owed" : late ? `Owed since ${dMonth(late.dueOn)}` : `Due on ${dMonth(sel.next.dueOn)}`}</span>{can.money && sel.next && <PopLink m="due" id={sel.next.id}>Change the date</PopLink>}</div>
          <div className="acts">{can.money && sel.next && <PopLink m="payment" id={sel.next.id} className="btn primary">Record payment</PopLink>}<LinkBtn href={`/reports/preview?report=statement&contractor=${sel.id}`}>Statement</LinkBtn></div>
        </section>
        <section>
          <KV k="Contract value">{sel.contractValue ? say(sel, sel.contractValue) : "Not set"}</KV><KV k="Certified">{say(sel, sel.certified)}</KV><KV k="Paid">{say(sel, sel.paid)}</KV>
          {sel.contractValue > 0 && <><KV k="Left on contract">{say(sel, sel.contractValue - sel.certified)}</KV><div className="bar thin" style={{ marginTop: 6 }}><div style={{ width: `${Math.min(100, used(sel)!)}%` }} /></div></>}
        </section>
        <section>
          <Head title="Invoices">{can.money && <PopLink m="add-invoice" id={sel.id}>Add</PopLink>}</Head>
          {sel.invoices.filter((i) => i.balance > 0).map((i) => { const file = papers.find(([x]) => x === i.id)?.[1]; const inside = <><I name="receipt" tone="blue" /><span className="grow">{[i.number, i.period].filter(Boolean).join(", ")}</span><b>{say(sel, i.balance)}</b></>; return <div key={i.id}>{file ? <Link href={`/files/${file}`} className="file-row">{inside}</Link> : <div className="file-row">{inside}</div>}{can.money && !file && <div className="links" style={{ margin: "0 0 4px 23px" }}><PopLink m="upload" to={`invoice:${i.id}`}>Add the invoice file</PopLink></div>}</div>; })}
          {!sel.invoices.some((i) => i.balance > 0) && <p className="m">No unpaid invoices.</p>}
        </section>
        {late && <section>
          <Head title="Reminders">{can.money && late.remindedOn !== today && <button className="link" disabled={busy} onClick={async () => { setBusy(true); await act("invoice.remind", { id: late.id }, { done: "Reminder sent to the people who approve payments" }); setBusy(false); }}>Send now</button>}</Head>
          {late.remindedOn && <Log when={late.remindedOn === today ? "Today" : dm(late.remindedOn)}>Sent to {people.join(" and ")}</Log>}
          <Log when={late.remindedOn ? dm(addDays(late.remindedOn, 7)) : dayOrToday(addDays(today, 1), today)} hollow>{late.remindedOn ? "Next" : "First reminder"}, if still unpaid</Log>
        </section>}
      </Panel>}
    </div>
  </>;
}
