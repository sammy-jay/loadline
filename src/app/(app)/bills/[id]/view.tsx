"use client";
import Link from "next/link";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Draft } from "@/components/assist";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Head, I, Kpi, KV, Log, Pill, PopLink } from "@/components/ui";
import { duePill } from "@/lib/due";
import { dm, dMonthYear, local } from "@/lib/dates";
import { money, plural } from "@/lib/format";
import { rangeText } from "@/lib/bills";
import { words } from "@/lib/sides";

/** One bill or invoice: what it charges for, whether that is right, and what both sides said about it. */
export function Bill({ b, c, lines, found, wrong, pays, talks, files, past }: ViewData<"bill">) {
  const { refs: { can, today, side }, act } = useLive(), ours = c.side !== "out", w = words(c.side), [text, setText] = useState(""), [busy, setBusy] = useState(false), [why, setWhy] = useState(""), d = b.dispute;
  const say = (n: number) => money(n, c.currency), name = b.number ?? (b.status === "draft" ? "Draft invoice" : b.period), due = duePill(b.balance, b.dueOn, today), net = b.amount + b.credit - b.taxes.reduce((n, t) => n + t.amount, 0);
  const go = async (action: string, payload: object, done: string) => { setBusy(true); const r = await act(action, payload, { done }); setBusy(false); return r.ok; };
  const state = b.status === "draft" ? <Pill>Draft</Pill> : b.status === "void" ? <Pill>Cancelled</Pill> : <Pill tone={due.tone}>{b.balance <= 0 ? "Paid" : due.label}</Pill>;
  return <>
    <Top title={name} crumb={[w.bills, "/service-charges"]} sub={c.name}>
      <a className="btn" href={`/api/invoices/${b.id}`}>PDF</a>
      {can.money && b.status === "draft" && <PopLink m="send-invoice" id={b.id} className="btn primary">Send invoice</PopLink>}
      {can.money && b.status === "open" && b.balance > 0 && side === c.side && <PopLink m="payment" id={b.id} className="btn primary">Record payment</PopLink>}
    </Top>
    <section className="kpis"><Kpi label={w.bill} value={say(b.amount)} note={b.credit ? `${say(b.credit)} taken off` : ""} /><Kpi label="Paid" value={say(b.paid)} /><Kpi label={w.owed} value={b.status === "open" ? say(b.balance) : say(0)} bad={due.tone === "red" && b.balance > 0 && b.status === "open"} />{ours ? <Kpi label="Too much on it" value={say(wrong)} bad={wrong > 0} /> : <Kpi label="Due on" value={b.status === "draft" ? "When sent" : dm(b.dueOn)} />}</section>
    <div className="split">
      <div className="main">
        {found.length > 0 && <section className="sec"><div className="check-box"><b><I name="alert" tone="red" /> This bill does not match your records</b><ul>{found.map((f, n) => <li key={n}><span className="grow">{f.text}</span>{f.amount > 0 && <b>{say(f.amount)}</b>}</li>)}</ul>{why && <p className="why">{why}<span className="s">Written by the assistant from the differences above.</span></p>}{can.money && !d && <PopLink m="dispute" id={b.id} className="btn primary">Dispute {wrong ? say(wrong) : "it"}</PopLink>}{!why && <Draft kind="explain" id={b.id} label="Explain this" onText={setWhy} />}</div></section>}
        {d && <section className="sec"><div className={`said${d.state === "open" ? "" : " m"}`}><b>{d.state === "open" ? `${say(d.amount)} is disputed` : `Settled${b.credit ? `, ${say(b.credit)} taken off` : ""}`}</b><p>{d.reason}</p>
          {d.state === "open" && d.offer && <p><b>{d.offer.side === c.side ? (ours ? "You asked" : "You offered") : `${c.name} ${ours ? "offers" : "asks you"}`} to take off {say(d.offer.amount)}</b></p>}
          {d.state === "open" && can.money && <div className="acts">{d.offer && d.offer.side !== c.side && <button className="btn primary" disabled={busy} onClick={() => void go("dispute.accept", { id: b.id, amount: d.offer!.amount }, "Agreed")}>Accept {say(d.offer.amount)}</button>}<PopLink m="dispute" id={b.id} to="offer" className="btn">{b.both ? (d.offer ? "Make another offer" : "Make an offer") : "Write down what was agreed"}</PopLink></div>}</div></section>}
        <section className="sec"><Head title="What it is for" />
          {lines.length ? <div className="scroll"><table className="tbl end rows flush two-line"><thead><tr><th style={{ width: "48%" }}>Line</th><th style={{ width: "20%" }}>Days</th>{ours && <th style={{ width: "16%" }}>By your records</th>}<th className="r" style={{ width: "16%" }}>Amount</th></tr></thead>
            <tbody>{lines.map((l, n) => { const bad = found.some((f) => f.line === n), sub = l.from && l.to ? rangeText({ from: l.from, to: l.to }) : ""; return <tr key={n}><th className="t"><b>{l.rentalId && l.code ? <Link href={`/rentals?id=${l.rentalId}`}>{l.text}</Link> : l.ticketId ? <Link href={`/tickets?id=${l.ticketId}`}>{l.text}</Link> : l.text}</b>{l.code && <span className="s">{l.code}</span>}<span className="ph">{[sub, l.days ? plural(l.days, "day") : ""].filter(Boolean).join(", ")}</span>{ours && l.agreed && bad && <span className="ph red">Your records: {say(l.agreed.amount)}</span>}</th>
              <td>{l.days !== null ? plural(l.days, "day") : sub ? "" : <span className="m">Not by day</span>}{sub && <span className="s">{sub}</span>}</td>{ours && <td className={bad ? "red" : "m"}>{l.agreed ? <>{say(l.agreed.amount)}<span className="s">{plural(l.agreed.days, "day")}{l.agreed.standby ? `, ${l.agreed.standby} on standby` : ""}</span></> : l.kind === "hire" ? "No such hire" : ""}</td>}<td className="r v1"><b>{say(l.amount)}</b></td></tr>; })}</tbody></table></div>
            : <p className="m" style={{ padding: "4px 0" }}>{b.period} charges. {ours ? "Nothing was written down line by line, so it cannot be checked against your hires." : ""}</p>}
          {(b.taxes.length > 0 || b.credit > 0) && <div className="sums"><KV k="Before tax">{say(net)}</KV>{b.taxes.map((t) => <KV key={t.name} k={`${t.name}, ${t.pct}%`}>{say(t.amount)}</KV>)}{b.credit > 0 && <KV k="Taken off">-{say(b.credit)}</KV>}<KV k={<b className="b">Total</b>}><b className="b">{say(b.amount)}</b></KV></div>}
          {b.note && <p className="note" style={{ marginTop: 12, whiteSpace: "pre-line" }}>{b.note}</p>}</section>
        <section className="sec"><Head title={b.both ? `Messages with ${c.name}` : "Notes"} />
          {talks.map((t) => { const l = local(new Date(t.at)); return <div key={t.id} className="entry"><div className="s">{t.who}, {t.company}, {dm(l.date)} at {l.time}</div><p className="wrap" style={{ whiteSpace: "pre-line" }}>{t.text}</p></div>; })}
          {!talks.length && <p className="m">{b.both ? "Both companies can read what is written here." : `Only your company sees this. ${c.name} is not connected.`}</p>}
          {can.money && b.status !== "void" && <form className="talk" onSubmit={async (e) => { e.preventDefault(); if (text.trim() && (await go("dispute.say", { id: b.id, text }, b.both ? `Sent to ${c.name}` : "Note saved"))) setText(""); }}><textarea className="input" aria-label={b.both ? "Message" : "Note"} value={text} onChange={(e) => setText(e.target.value)} placeholder={b.both ? `Write to ${c.name}` : "Write a note"} /><button className="btn" disabled={busy || !text.trim()}>{b.both ? "Send" : "Save"}</button></form>}</section>
      </div>
      <aside className="aside" style={{ "--w": "300px" } as never}>
        <section><div className="between" style={{ alignItems: "center" }}><b><Link href={`/contractors/${c.id}`} className="quiet">{c.name}</Link></b>{state}</div>
          <div style={{ marginTop: 8 }}>{b.sentOn && <KV k="Sent">{dMonthYear(b.sentOn)}</KV>}{b.status !== "draft" && <KV k="Due">{dMonthYear(b.dueOn)}</KV>}{b.promisedOn && <KV k="They promised">{dMonthYear(b.promisedOn)}</KV>}{b.both && <KV k="In both accounts">Yes</KV>}</div>
          {can.money && b.status === "open" && b.balance > 0 && side === c.side && <div className="acts">{!ours && <><PopLink m="chase" id={b.id} className="btn">Send a reminder</PopLink><PopLink m="promise" id={b.id} className="btn">They promised to pay</PopLink></>}{ours && !d && <PopLink m="dispute" id={b.id} className="btn">Dispute</PopLink>}{ours && <PopLink m="due" id={b.id} className="btn">Change due date</PopLink>}</div>}
          {can.moneyFull && !ours && (b.status === "draft" || (b.status === "open" && !b.paid)) && <div className="links"><PopLink m="void-invoice" id={b.id} to={b.status === "draft" ? "draft" : undefined}>{b.status === "draft" ? "Throw this draft away" : "Cancel this invoice"}</PopLink></div>}</section>
        <section><Head title="Payments" />{pays.map((p) => <Log key={p.id} when={dm(p.paidOn)}><b>{say(p.amount)}</b>{p.reference && <span className="s" style={{ display: "block" }}>{p.reference}</span>}</Log>)}{!pays.length && <p className="m">Nothing paid yet.</p>}</section>
        <section><Head title="Files"><PopLink m="upload" to={`invoice:${b.id}`}>Add</PopLink></Head>{files.map((f) => <Link key={f.id} href={`/files/${f.id}`} className="file-row"><I name="file" /><span className="grow">{f.name}</span></Link>)}{!files.length && <p className="m">No files yet.</p>}</section>
        {past.length > 0 && <section><Head title="History" />{past.map((p, n) => <Log key={n} when={dm(p.on)}>{p.text}</Log>)}</section>}
      </aside>
    </div>
  </>;
}
