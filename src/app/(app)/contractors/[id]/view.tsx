"use client";
import Link from "next/link";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { useRefs } from "@/components/live";
import { Top } from "@/components/top";
import { CurrencySeg, Head, Kpi, KV, LinkBtn, Log, Pill, PopLink, useChoice } from "@/components/ui";
import { rentalState } from "@/lib/calc";
import { hireCost, ratesNow } from "@/lib/hire";
import { duePill } from "@/lib/due";
import { addDays, daysBetween, dm, dmy, local, wdm } from "@/lib/dates";
import { words } from "@/lib/sides";
import { initials, plural, show, type ShowIn } from "@/lib/format";

type File = ViewData<"contractor">["files"][number];
const H = ({ c }: { c: [string, number, number?][] }) => <thead><tr>{c.map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>;
const tall = { "--h": "46px" } as never;

export function Contractor({ c, rentals, files, past, record, link }: ViewData<"contractor">) {
  const { today, company, can, user } = useRefs(), w = words(c.side), out = c.side === "out";
  const [showIn, setShowIn] = useChoice<ShowIn>("money", "billed");
  const [older, setOlder] = useState(false);
  const rate = company.fxRate, say = (n: number, cur = c.currency) => show(n, cur, showIn, rate);
  const due = duePill(c.balance, c.next?.dueOn ?? null, today), used = c.contractValue ? Math.round((c.certified / c.contractValue) * 100) : null;
  const recent = past.filter((p) => p.on >= addDays(today, -30));
  const shown = older || !recent.length ? past : recent;
  const expiry = (f: File) => { if (f.missing) return <Pill tone="red">Missing</Pill>; if (!f.expiresOn) return null; const n = daysBetween(today, f.expiresOn); return n < 0 ? <Pill tone="red">Expired {dm(f.expiresOn)}</Pill> : n <= 30 ? <Pill tone="yellow">{plural(n, "day")} left</Pill> : <Pill tone="green">{dmy(f.expiresOn)}</Pill>; };
  return <>
    <Top title={c.name} crumb={[w.parties, "/contractors"]} sub={[c.service, c.contractNo].filter(Boolean).join(", ")}>
      {can.moneyFull && <a className="btn wide-only" href={`/api/audit/${c.id}`} title="Every document and log line about this contract, in one ZIP">Audit pack</a>}
      {can.money && <PopLink m="edit-contractor" id={c.id} className="btn">Change details</PopLink>}{can.seeMoney && <LinkBtn href={`/reports/preview?report=statement&contractor=${c.id}`}>Statement</LinkBtn>}{can.money && out && <PopLink m="bill" id={c.id} className="btn primary">New invoice</PopLink>}{can.money && !out && (c.next ? <PopLink m="payment" id={c.next.id} className="btn primary">Record payment</PopLink> : <PopLink m="add-invoice" id={c.id} className="btn primary">Add an invoice</PopLink>)}
    </Top>
    {can.seeMoney && <section className="kpis">
      <Kpi label={w.owed} value={say(c.balance)} bad={due.tone === "red"} note={c.balance > 0 ? (due.tone === "red" ? due.label : `due ${due.label}`) : ""} /><Kpi label={out ? "Invoiced" : "Certified"} value={say(c.certified)} /><Kpi label="Paid" value={say(c.paid)} />
      <Kpi label="Left on contract" value={c.contractValue ? say(c.contractValue - c.certified) : "Not set"} note={c.contractValue ? `of ${say(c.contractValue)}` : ""} />
    </section>}
    <div className="split">
      <div className="main">
        <section className="sec line"><Head title={out ? "On hire to them" : "Equipment"}><CurrencySeg value={showIn} onPick={setShowIn} /></Head>
          {rentals.length ? <div className="scroll"><table className="tbl end rows flush" style={tall}><H c={[["Item", 30], ["Serial", 16], ["Days", 10, 1], ["Day rate", 14, 1], [out ? "Earned" : "Cost to date", 16, 1], ["Status", 14, 1]]} />
            <tbody>{rentals.map((r) => { const st = rentalState(r, today, company.warnDays), { days, cost } = hireCost(r, today), dayRate = ratesNow(r, today).dayRate; return <tr key={r.id}><th className="t"><b><Link href={`/rentals?${r.returnedOn ? "tab=returned&" : ""}id=${r.id}`} className="quiet">{r.name}</Link></b><span className="ph">{plural(days, "day")} at {say(dayRate, r.currency)}</span></th><td className="m">{r.serial}</td><td className="r">{days}</td><td className="r">{say(dayRate, r.currency)}</td><td className="r v1"><b>{say(cost, r.currency)}</b></td><td className="r v2"><Pill tone={st.tone}>{st.label}</Pill></td></tr>; })}</tbody></table></div>
            : <p className="m" style={{ padding: "4px 0 6px" }}>Nothing on hire {out ? "to" : "from"} {c.shortName}.</p>}</section>
        {can.seeMoney && <section className="sec line"><Head title={w.bills}>{can.money && !out && c.next && <PopLink m="add-invoice" id={c.id}>Add an invoice</PopLink>}</Head>
          {c.invoices.length ? <div className="scroll"><table className="tbl end rows flush" style={tall}><H c={[["Invoice", 30], ["For", 26], ["Due", 16], ["Amount", 14, 1], ["Status", 14, 1]]} />
            <tbody>{[...c.invoices].reverse().map((i) => { const p = duePill(i.balance, i.dueOn, today); return <tr key={i.id}><th className="t"><Link href={`/bills/${i.id}`}>{i.number ?? "No number"}</Link><span className="ph">{i.period}, due {can.money && i.balance > 0 ? <PopLink m="due" id={i.id}>{dm(i.dueOn)}</PopLink> : dm(i.dueOn)}</span></th><td>{i.period}</td><td>{can.money && i.balance > 0 ? <PopLink m="due" id={i.id} className="quiet" aria-label={`Change the due date, ${wdm(i.dueOn)}`}>{wdm(i.dueOn)}</PopLink> : wdm(i.dueOn)}</td><td className="r v1"><b>{say(i.amount)}</b></td><td className="r v2"><Pill tone={p.tone}>{i.balance <= 0 ? `Paid ${i.paidOn ? dm(i.paidOn) : ""}` : i.paid > 0 && p.tone !== "red" ? `${say(i.balance)} left` : p.label}</Pill></td></tr>; })}</tbody></table></div>
            : <p className="m" style={{ padding: "4px 0 6px" }}>No invoices yet.</p>}</section>}
        <section className="sec"><Head title="Files">{user.role !== "Viewer" && <PopLink m="upload" to={`contractor:${c.id}`}>Upload</PopLink>}</Head>
          {files.length ? <div className="scroll"><table className="tbl end rows flush" style={tall}><H c={[["File", 44], ["Type", 18], ["Added by", 20], ["Expiry", 18, 1]]} />
            <tbody>{files.map((f) => <tr key={f.id}><th className="t"><Link href={`/files/${f.id}`}>{f.name}</Link><span className="ph">{f.type}{f.addedBy ? `, added by ${f.addedBy}` : ", not received"}</span></th><td>{f.type}</td><td>{f.addedBy ?? <span className="m">Not received</span>}</td><td className="r v1">{expiry(f)}</td></tr>)}</tbody></table></div>
            : <p className="m" style={{ padding: "4px 0 6px" }}>No files yet.</p>}</section>
      </div>
      <aside className="aside" style={{ "--w": "290px" } as never}>
        <section><div style={{ display: "flex", gap: 10, alignItems: "center" }}><span className="avatar" style={{ width: 32, height: 32, fontSize: 12, background: "#c9e4f5" }}>{initials(c.contactName ?? c.name)}</span><div><b style={{ display: "block" }}>{c.contactName ?? "No contact yet"}</b><div className="s">{c.contactRole ?? c.contactEmail ?? "Add one when you message them"}</div></div></div>
          {can.rentals && <div style={{ marginTop: 12 }}><PopLink m="message" id={c.id} className="btn">Send a message</PopLink></div>}</section>
        <section><Head title={link?.status === "open" ? "Connected" : "Work together"}>{can.rentals && (link?.status === "open" ? can.people && <PopLink m="disconnect" id={c.id}>Disconnect</PopLink> : <PopLink m="connect" id={c.id}>{link?.status === "invited" ? "Invite again" : "Invite"}</PopLink>)}</Head>
          <p className="m">{link?.status === "open" ? `Connected since ${dmy(local(link.at).date)}. Hires you share and ${out ? "invoices you send" : "bills they send"} show up in both accounts.` : link?.status === "invited" ? `Invited${link.email ? ` at ${link.email}` : ""} on ${dm(local(link.at).date)}, not accepted yet.` : link?.status === "declined" ? "They turned the invitation down." : `Invite ${c.shortName} and you both work from the same hire record.`}</p></section>
        {record && <section><Head title="Track record" />{record.rows.map((r) => <KV key={r.label} k={r.label}><span className={r.bad ? "red" : undefined}>{r.value}</span></KV>)}<p className="s" style={{ marginTop: 4 }}>{record.from}, from your own records only.</p></section>}
        <section><Head title="Contract" /><KV k="Number">{c.contractNo || "Not set"}</KV>{c.endsOn && <KV k="Ends"><span className={daysBetween(today, c.endsOn) < 0 ? "red" : undefined}>{dmy(c.endsOn)}</span></KV>}{can.seeMoney && <><KV k="Value">{c.contractValue ? say(c.contractValue) : "Not set"}</KV>{used !== null && <><KV k="Used">{used}%</KV><div className="bar thin"><div className={used > 100 ? "red" : undefined} style={{ width: `${Math.min(100, used)}%` }} /></div></>}</>}</section>
        <section><Head title="History">{!older && past.length > shown.length && <button className="link" onClick={() => setOlder(true)}>Older</button>}</Head>{shown.map((p, n) => <Log key={n} when={dm(p.on)}>{p.text}</Log>)}{!past.length && <p className="m">Nothing yet.</p>}</section>
      </aside>
    </div>
  </>;
}
