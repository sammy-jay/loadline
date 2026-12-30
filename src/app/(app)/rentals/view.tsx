"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Past } from "@/data/history";
import type { RentalRow } from "@/data/tables";
import { Icon } from "@/components/icons";
import { useRefs } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { CurrencySeg, Empty, Find, Head, I, Kpi, KV, LinkBtn, Log, matches, Pill, PickRow, PopLink, Seg, Tabs, useChoice, type Tone } from "@/components/ui";
import { daysOnHire, rentalState, schedule } from "@/lib/calc";
import { dm, local, monthShort } from "@/lib/dates";
import { plural, show, total, type ShowIn } from "@/lib/format";

type Row = RentalRow & { site: string; past: Past[]; files: { id: number; name: string; pill: { tone: Tone; label: string } | null }[] };
type Tab = "hire" | "late" | "ending" | "returned";

export function Rentals({ rows }: { rows: Row[] }) {
  const { today, company, can } = useRefs();
  const rate = company.fxRate;
  const [showIn, setShowIn] = useChoice<ShowIn>("money", "billed");
  const [tab, setTab] = useChoice<Tab>("tab", "hire");
  const [view, setView] = useChoice<"list" | "schedule">("view", "list");
  const [picked, pick] = useChoice<string>("id", "");
  const [find, setFind] = useState("");
  const all = useMemo(() => rows.map((r) => {
    const state = rentalState(r, today, company.warnDays), days = daysOnHire(r.startOn, r.returnedOn ?? today);
    return { ...r, state, days, cost: days * r.dayRate, over: state.over * r.dayRate };
  }), [rows, today, company.warnDays]);
  const open = all.filter((r) => !r.returnedOn), late = open.filter((r) => r.state.over > 0), ending = open.filter((r) => !r.state.over && r.state.left <= 7), back = all.filter((r) => r.returnedOn);
  const sets = { hire: open, late, ending, returned: back };
  const wanted = all.find((r) => String(r.id) === picked);
  const list = sets[tab].filter((r) => matches(find, r.name, r.serial, r.waybill, r.code, r.contractor));
  const toggle = (r: Row) => pick(r === sel ? "" : String(r.id));
  const sel = (wanted && (list.includes(wanted) || !find) ? wanted : null);
  const to = showIn === "NGN" ? "NGN" : "USD";
  const sum = (x: typeof all, k: "cost" | "dayRate" | "over") => total(x.map((r) => ({ minor: r[k], currency: r.currency })), to, rate);
  const say = (r: Row, minor: number) => show(minor, r.currency, showIn, rate);
  return <>
    <Top title="Rentals">
      {can.rentals && <><LinkBtn href="/import?kind=rentals"><Icon name="sheet" size={14} />Import</LinkBtn><PopLink m="add-rental" className="btn primary"><Icon name="plus" size={14} />Add rental</PopLink></>}
    </Top>
    <section className="kpis">
      <Kpi label="On hire" value={open.length} note={open.length === 1 ? "item" : "items"} />
      <Kpi label="Cost to date" value={sum(open, "cost")} />
      <Kpi label="Running cost" value={sum(open, "dayRate")} note="a day" />
      <Kpi label="Late off-hire" value={sum(late, "over")} bad={late.length > 0} note={plural(late.length, "item")} />
    </section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["hire", "On hire", open.length], ["late", "Late", late.length], ["ending", "Ending soon", ending.length], ["returned", "Returned", back.length]]}>
      <Find label="Name, serial, waybill" value={find} onChange={setFind} />
      <CurrencySeg value={showIn} onPick={setShowIn} />
      {tab !== "returned" && <Seg label="Show as" value={view} onPick={setView} items={[["list", "List"], ["schedule", "Schedule"]]} />}
    </Tabs>
    <div className="split">
      <div className="main">
        {list.length && view === "schedule" && tab !== "returned" ? <Schedule rows={list} today={today} pick={(id) => pick(String(id))} /> : list.length ? <div className="scroll"><table className="tbl wide two-line rows">
          <thead><tr>{([["Equipment", 30], ["Contractor", 21], [tab === "returned" ? "Returned" : "Off-hire", 12], ["Days", 9, 1], ["Cost to date", 15, 1], ["Status", 13, 1]] as [string, number, number?][]).map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>
          <tbody>{list.map((r) => (
            <PickRow key={r.id} on={r === sel} onPick={() => toggle(r)}>
              <th className="t"><button className="row-btn" aria-pressed={r === sel} onClick={() => toggle(r)}>{r.name}</button><span className="s wide-only">{r.code}, {r.serial}</span><span className="ph">{r.contractor}</span><span className="ph">{r.returnedOn ? `Returned ${dm(r.returnedOn)}` : `Off-hire ${dm(r.endOn)}`}, {plural(r.days, "day")}</span></th><td>{r.contractor}</td><td>{dm(r.returnedOn ?? r.endOn)}</td>
              <td className="r">{r.days}</td><td className="r v1"><b>{say(r, r.cost)}</b></td><td className="r v2"><Pill tone={r.state.tone}>{r.state.label}</Pill></td>
            </PickRow>))}</tbody></table></div>
          : <Empty icon="timer" title={find ? `Nothing matches "${find}"` : tab === "hire" ? "Nothing is on hire yet" : tab === "late" ? "Nothing is late" : tab === "ending" ? "Nothing ends in the next 7 days" : "Nothing has been returned yet"}>
            {find ? "Try the name, serial number, waybill or contractor." : tab === "hire" && can.rentals && <>Add the first rental, or bring in the sheet you use today.<div><PopLink m="add-rental" className="btn primary">Add rental</PopLink></div></>}</Empty>}
      </div>
      {sel && <Panel name={sel.name} onClose={() => pick("")}><Side key={sel.id} r={sel} say={say} edit={can.rentals} today={today} /></Panel>}
    </div>
  </>;
}

function Schedule({ rows, today, pick }: { rows: Row[]; today: string; pick(id: number): void }) {
  const s = schedule(rows, today);
  return (
    <section className="sec">
      <Head title="Hire schedule"><span style={{ display: "flex", gap: 14 }}><span className="key"><i />Used</span><span className="key"><i className="plan" />Planned</span><span className="key"><i className="late" />Late</span></span></Head>
      <div className="scroll"><div className="gantt">
        <div className="grid">{s.months.map((m) => <span key={m.on} style={{ left: `${m.left}%` }}>{monthShort(m.on)}</span>)}</div>
        {rows.map((r) => {
          const a = s.pct(r.startOn), end = s.pct(r.endOn), used = Math.min(end, s.now);
          return <button key={r.id} className="row" onClick={() => pick(r.id)}><span className="clip">{r.name}</span><span>
            {used > a && <i style={{ left: `${a}%`, width: `${used - a}%`, ...(end !== used || r.endOn < today ? { borderRadius: "3px 0 0 3px" } : {}) }} />}
            {r.endOn < today ? <i className="late" style={{ left: `${end}%`, width: `${s.now - end}%` }} /> : end > s.now && <i className="plan" style={{ left: `${Math.max(a, s.now)}%`, width: `${end - Math.max(a, s.now)}%` }} />}
          </span></button>;
        })}
        <div className="grid"><span className="now" style={{ left: `${s.now}%` }} /><span className="now-tag" style={{ left: `${s.now}%` }}>{dm(today)}</span></div>
      </div></div>
    </section>
  );
}

function Side({ r, say, edit, today }: { r: Row & { state: ReturnType<typeof rentalState>; days: number; cost: number; over: number }; say(r: Row, minor: number): string; edit: boolean; today: string }) {
  const planned = daysOnHire(r.startOn, r.endOn), late = r.state.over > 0;
  const asked = r.offHireAskedAt ? dm(local(r.offHireAskedAt).date) : null;
  return <>
    <section><div className="name-row"><div className="grow"><b>{r.name}</b><div className="s">{r.code}, {r.contractor}</div></div><Pill tone={r.state.tone}>{r.state.label}</Pill></div></section>
    <section>
      <div className="between"><span className="big">{say(r, late ? r.over : r.cost)}</span><span className={late ? "red b5" : "m"}>{say(r, r.dayRate)} a day</span></div>
      <div className="s" style={{ marginBottom: 10 }}>{late ? "Spent past off-hire" : r.returnedOn ? "Total cost" : `Cost to date, of ${say(r, planned * r.dayRate)} planned`}</div>
      <div className="split-bar">{late ? <><div style={{ flex: planned }} /><div className="red" style={{ flex: r.state.over }} /></> : r.returnedOn ? <div style={{ flex: 1 }} /> : <><div style={{ flex: r.days }} />{r.state.left > 0 && <div style={{ flex: r.state.left, background: "var(--track)" }} />}</>}</div>
      <div className="between s" style={{ marginTop: 5 }}><span>{dm(r.startOn)}</span><span>{r.returnedOn ? `Returned ${dm(r.returnedOn)}` : `Off-hire ${dm(r.endOn)}`}</span></div>
      {edit && !r.returnedOn && <div className="acts"><PopLink m="off-hire" id={r.id} className={`btn${asked ? "" : " primary"}`}>{asked ? "Ask again" : "Request off-hire"}</PopLink><PopLink m="extend" id={r.id} className="btn">Extend hire</PopLink></div>}
      {asked && !r.returnedOn && <p className="s" style={{ marginTop: 8 }}>Off-hire asked for on {asked}. The hire runs until it is marked as returned.</p>}
    </section>
    <section>
      <KV k="Cost to date">{say(r, r.cost)}</KV><KV k="Days on hire">{r.days}</KV><KV k="Serial">{r.serial}</KV>{r.waybill && <KV k="Waybill">{r.waybill}</KV>}{r.site && <KV k="Site">{r.site}</KV>}
      <KV k="Contract"><Link href={`/contractors/${r.contractorId}`}>{r.contractNo}</Link></KV>
    </section>
    <section>
      <Head title="Files"><PopLink m="upload" to={`rental:${r.id}`}>Add</PopLink></Head>
      {r.files.map((f) => <Link key={f.id} href={`/files/${f.id}`} className="file-row"><I name="file" /><span className="grow">{f.name}</span>{f.pill && <Pill tone={f.pill.tone}>{f.pill.label}</Pill>}</Link>)}
      {!r.files.length && <p className="m">No files yet.</p>}
    </section>
    <section><Head title="History">{edit && !r.returnedOn && r.startOn <= today && <PopLink m="returned" id={r.id}>Mark as returned</PopLink>}</Head>{r.past.map((h, n) => <Log key={n} when={dm(h.on)}>{h.text}</Log>)}</section>
  </>;
}
