"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Past } from "@/data/history";
import type { ShareView } from "@/data/share";
import type { RentalRow } from "@/data/tables";
import { Icon } from "@/components/icons";
import { useRefs } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { CurrencySeg, Empty, Find, Head, I, Kpi, KV, LinkBtn, Log, matches, Pill, PickRow, PopLink, Seg, Tabs, useChoice, type Tone } from "@/components/ui";
import { rentalState, schedule } from "@/lib/calc";
import { chargedTo, costUntil, dayOf, hireCost, lateCost, ratesNow } from "@/lib/hire";
import { words } from "@/lib/sides";
import { Shared } from "./shared";
import { dm, local, monthShort } from "@/lib/dates";
import { plural, show, total, type ShowIn } from "@/lib/format";

type Row = RentalRow & { site: string; past: Past[]; share: ShareView | null; files: { id: number; name: string; pill: { tone: Tone; label: string } | null }[] };
type Full = Row & { state: ReturnType<typeof rentalState>; days: number; cost: number; over: number; now: number };
type Tab = "hire" | "late" | "ending" | "planned" | "returned";

export function Rentals({ rows }: { rows: Row[] }) {
  const { today, company, can, side } = useRefs(), w = words(side), out = side === "out";
  const rate = company.fxRate;
  const [showIn, setShowIn] = useChoice<ShowIn>("money", "billed");
  const [tab, setTab] = useChoice<Tab>("tab", "hire");
  const [view, setView] = useChoice<"list" | "schedule">("view", "list");
  const [picked, pick] = useChoice<string>("id", "");
  const [find, setFind] = useState("");
  const all = useMemo(() => rows.map((r) => {
    const c = hireCost(r, today);
    return { ...r, state: rentalState(r, today, company.warnDays), days: c.days, cost: c.cost, over: r.returnedOn ? 0 : lateCost(r, today).cost, now: r.returnedOn || r.startOn > today ? 0 : dayOf(r, today).rate };
  }), [rows, today, company.warnDays]);
  const open = all.filter((r) => !r.returnedOn && r.startOn <= today), planned = all.filter((r) => !r.returnedOn && r.startOn > today), late = open.filter((r) => r.state.over > 0), ending = open.filter((r) => !r.state.over && r.state.left <= 7), back = all.filter((r) => r.returnedOn);
  const sets = { hire: open, late, ending, planned, returned: back };
  const wanted = all.find((r) => String(r.id) === picked);
  const list = sets[tab].filter((r) => matches(find, r.name, r.serial, r.waybill, r.code, r.contractor));
  const toggle = (r: Row) => pick(r === sel ? "" : String(r.id));
  const sel = (wanted && (list.includes(wanted) || !find) ? wanted : null);
  const to = showIn === "NGN" ? "NGN" : "USD";
  const sum = (x: typeof all, k: "cost" | "now" | "over") => total(x.map((r) => ({ minor: r[k], currency: r.currency })), to, rate);
  const say = (r: Row, minor: number) => show(minor, r.currency, showIn, rate);
  return <>
    <Top title="Hires">
      {can.rentals && <>{!out && <LinkBtn href="/import?kind=rentals"><Icon name="sheet" size={14} />Import</LinkBtn>}<PopLink m="add-rental" className="btn primary"><Icon name="plus" size={14} />Add hire</PopLink></>}
    </Top>
    <section className="kpis">
      <Kpi label="On hire" value={open.length} note={open.length === 1 ? "item" : "items"} />
      <Kpi label={out ? "Earned to date" : "Cost to date"} value={sum(open, "cost")} />
      <Kpi label={out ? "Earning now" : "Running cost"} value={sum(open, "now")} note="a day" />
      <Kpi label={out ? "Past off-hire" : "Late off-hire"} value={sum(late, "over")} bad={!out && late.length > 0} note={plural(late.length, "item")} />
    </section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["hire", "On hire", open.length], ["late", "Late", late.length], ["ending", "Ending soon", ending.length], ...(planned.length ? [["planned", "Planned", planned.length] as [Tab, string, number]] : []), ["returned", "Returned", back.length]]}>
      <Find label="Name, serial, waybill" value={find} onChange={setFind} />
      <CurrencySeg value={showIn} onPick={setShowIn} />
      {tab !== "returned" && <Seg label="Show as" value={view} onPick={setView} items={[["list", "List"], ["schedule", "Schedule"]]} />}
    </Tabs>
    <div className="split">
      <div className="main">
        {list.length && view === "schedule" && tab !== "returned" ? <Schedule rows={list} today={today} pick={(id) => pick(String(id))} /> : list.length ? <div className="scroll"><table className="tbl wide two-line rows">
          <thead><tr>{([["Equipment", 30], [w.party, 21], [tab === "returned" ? "Returned" : "Off-hire", 12], ["Days", 9, 1], [out ? "Earned" : "Cost to date", 15, 1], ["Status", 13, 1]] as [string, number, number?][]).map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>
          <tbody>{list.map((r) => (
            <PickRow key={r.id} on={r === sel} onPick={() => toggle(r)}>
              <th className="t"><button className="row-btn" aria-pressed={r === sel} onClick={() => toggle(r)}>{r.name}</button><span className="s wide-only">{[r.code, r.serial].filter(Boolean).join(", ")}{r.share?.agreed && !r.share.stopped ? ", shared" : ""}</span><span className="ph">{r.contractor}</span><span className="ph">{r.cancelledAt ? "Cancelled" : r.returnedOn ? `Returned ${dm(r.returnedOn)}` : `Off-hire ${dm(r.endOn)}`}, {plural(r.days, "day")}</span></th><td>{r.contractor}</td><td>{dm(r.returnedOn ?? r.endOn)}</td>
              <td className="r">{r.days}</td><td className="r v1"><b>{say(r, r.cost)}</b></td><td className="r v2"><Pill tone={r.state.tone}>{r.state.label}</Pill></td>
            </PickRow>))}</tbody></table></div>
          : <Empty icon="timer" title={find ? `Nothing matches "${find}"` : tab === "hire" ? "Nothing is on hire yet" : tab === "late" ? "Nothing is late" : tab === "ending" ? "Nothing ends in the next 7 days" : tab === "planned" ? "Nothing is planned" : "Nothing has been returned yet"}>
            {find ? "Try the name, serial number, waybill or company." : tab === "hire" && can.rentals && <>{out ? "Add what is out with a client now." : "Add the first hire, or bring in the sheet you use today."}<div><PopLink m="add-rental" className="btn primary">Add hire</PopLink></div></>}</Empty>}
      </div>
      {sel && <Panel name={sel.name} onClose={() => pick("")}><Side key={sel.id} r={sel} say={say} edit={can.rentals} today={today} out={out} /></Panel>}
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

function Side({ r, say, edit, today, out }: { r: Full; say(r: Row, minor: number): string; edit: boolean; today: string; out: boolean }) {
  const { can, budgets } = useRefs();
  const plan = costUntil({ ...r, returnedOn: null }, r.endOn), late = r.state.over > 0, off = !!r.cancelledAt, going = !r.returnedOn && r.startOn <= today, soon = !r.returnedOn && !going;
  const asked = r.offHireAskedAt ? dm(local(r.offHireAskedAt).date) : null, shared = !!r.share?.agreed && !r.share.stopped, waits = r.share?.steps.find((s) => s.status === "open"), kind = going ? dayOf(r, today).type : "working", rates = ratesNow(r, today), count = hireCost(r, today), idle = count.standby + count.breakdown;
  const ends = [chargedTo(r, today), r.endOn].sort()[0];
  return <>
    <section><div className="name-row"><div className="grow"><b>{r.name}</b><div className="s">{r.code}, {r.contractor}</div></div><Pill tone={r.state.tone}>{r.state.label}</Pill></div></section>
    <section>
      <div className="between"><span className="big">{say(r, late ? r.over : soon ? plan.cost : r.cost)}</span><span className={late && !out ? "red b5" : "m"}>{say(r, going ? r.now : rates.dayRate)} a day</span></div>
      <div className="s" style={{ marginBottom: 10 }}>{off ? "Cancelled before it started" : late ? (out ? "Earned past the planned off-hire" : "Spent past off-hire") : soon ? "Planned in all" : r.returnedOn ? (out ? "Earned in all" : "Total cost") : `${out ? "Earned" : "Cost"} to date, of ${say(r, plan.cost)} planned`}</div>
      {!off && <div className="split-bar">{late ? <><div style={{ flex: Math.max(1, plan.days) }} /><div className={out ? "yellow" : "red"} style={{ flex: r.state.over }} /></> : r.returnedOn ? <div style={{ flex: 1 }} /> : <><div style={{ flex: r.days }} />{r.state.left > 0 && <div style={{ flex: r.state.left, background: "var(--track)" }} />}</>}</div>}
      {!off && <div className="between s" style={{ marginTop: 5 }}><span>{dm(r.startOn)}</span><span>{r.returnedOn ? `Returned ${dm(r.returnedOn)}` : `Off-hire ${dm(r.endOn)}`}</span></div>}
      {kind !== "working" && <p className="s" style={{ marginTop: 8 }}><Pill tone="yellow">{kind === "standby" ? "On standby" : "Broken down"}</Pill> <span style={{ marginLeft: 6 }}>{say(r, r.now)} a day now</span></p>}
      {edit && going && !r.agreedOff && <div className="acts"><PopLink m="off-hire" id={r.id} className={`btn${asked || out ? "" : " primary"}`}>{asked ? "Ask again" : shared ? "Propose the last day" : out ? "Ask for off-hire" : "Request off-hire"}</PopLink><PopLink m="extend" id={r.id} className="btn">Extend hire</PopLink></div>}
      {soon && <div className="acts">{edit && <PopLink m="extend" id={r.id} className="btn">Change the end</PopLink>}{can.full && !shared && <PopLink m="cancel-hire" id={r.id} className="btn">Cancel the hire</PopLink>}</div>}
      {r.agreedOff ? <p className="s" style={{ marginTop: 8 }}>Both sides agreed that {dm(r.agreedOff)} is the last day.</p> : asked && going && !waits && <p className="s" style={{ marginTop: 8 }}>Off-hire asked for on {asked}. The hire runs until it is marked as returned.</p>}
    </section>
    {!off && <Shared r={r} edit={edit} today={today} />}
    <section>
      <Head title="Terms">{edit && <PopLink m="edit-hire" id={r.id}>Change details</PopLink>}</Head>
      <KV k="Days on hire">{r.days}{idle > 0 && `, ${[count.standby ? `${count.standby} on standby` : "", count.breakdown ? `${count.breakdown} broken down` : ""].filter(Boolean).join(", ")}`}</KV>
      <KV k="Day rate">{say(r, rates.dayRate)}</KV>{rates.standbyRate !== null && <KV k="Standby rate">{say(r, rates.standbyRate)}</KV>}
      {r.serial && <KV k="Serial">{r.serial}</KV>}{r.waybill && <KV k="Waybill">{r.waybill}</KV>}{r.site && <KV k="Site">{r.site}</KV>}
      {budgets.some((b) => b.id === r.budgetId) && <KV k="Budget"><Link href={`/budgets?id=${r.budgetId}`}>{budgets.find((b) => b.id === r.budgetId)!.name}</Link></KV>}
      {r.equipmentId && <KV k="Equipment"><Link href={`/equipment?id=${r.equipmentId}`}>Open</Link></KV>}
      <KV k={out ? "Client" : "Contract"}><Link href={`/contractors/${r.contractorId}`}>{r.contractNo || r.contractor}</Link></KV>
      {edit && going && !r.agreedOff && ends && <div className="links" style={{ marginTop: 6 }}><PopLink m="days" id={r.id}>Standby or breakdown</PopLink><PopLink m="rate" id={r.id}>New rate</PopLink></div>}
      {r.note && <p className="note" style={{ marginTop: 10, whiteSpace: "pre-line" }}>{r.note}</p>}
    </section>
    <section>
      <Head title="Files"><PopLink m="upload" to={`rental:${r.id}`}>Add</PopLink></Head>
      {r.files.map((f) => <Link key={f.id} href={`/files/${f.id}`} className="file-row"><I name="file" /><span className="grow">{f.name}</span>{f.pill && <Pill tone={f.pill.tone}>{f.pill.label}</Pill>}</Link>)}
      {!r.files.length && <p className="m">No files yet.</p>}
    </section>
    <section><Head title="History">{edit && going && !r.agreedOff && <PopLink m="returned" id={r.id}>Mark as returned</PopLink>}</Head>{r.past.map((h, n) => <Log key={n} when={dm(h.on)}>{h.text}</Log>)}</section>
  </>;
}
