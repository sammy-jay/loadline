"use client";
import Link from "next/link";
import type { ViewData } from "@/data/views";
import { useRefs } from "@/components/live";
import { Top } from "@/components/top";
import { CurrencySeg, Empty, Head, I, Kpi, LinkBtn, Pill, PopLink, Tabs, useChoice } from "@/components/ui";
import { dm, monthStart } from "@/lib/dates";
import { money, plural, show, total, type ShowIn } from "@/lib/format";

const ICON = { late: "timer", standby: "timer", bill: "receipt", days: "timer", ticket: "pen" } as const;
/** What could still be saved or billed, and what came of it. An estimate is never called a saving. */
export function Savings({ tips, done, prices, buys }: ViewData<"savings">) {
  const { side, company, today, can } = useRefs(), ours = side === "in", rate = company.fxRate;
  const [tab, setTab] = useChoice<"open" | "done" | "prices" | "buy">("tab", "open"), [showIn, setShowIn] = useChoice<ShowIn>("money", "billed"), to = showIn === "NGN" ? "NGN" : "USD";
  const sum = (x: { minor: number; currency: "USD" | "NGN" }[]) => total(x, to, rate), month = done.filter((d) => d.on >= monthStart(today));
  const daily = tips.filter((t) => t.perDay > 0 && ours);
  return <>
    <Top title={ours ? "Savings" : "Not billed"}>{!ours && can.money && tips.length > 0 && <PopLink m="bill" className="btn primary">New invoice</PopLink>}</Top>
    <section className="kpis">
      {ours ? <Kpi label="You could stop paying" value={sum(daily.map((t) => ({ minor: t.perDay, currency: t.currency })))} note="a day" bad={daily.length > 0} /> : <Kpi label="You could bill" value={sum(tips.map((t) => ({ minor: t.amount, currency: t.currency })))} bad={tips.length > 0} />}
      {ours && <Kpi label="To dispute" value={sum(tips.filter((t) => t.kind === "bill").map((t) => ({ minor: t.amount, currency: t.currency })))} note={plural(tips.filter((t) => t.kind === "bill").length, "bill")} />}
      <Kpi label={ours ? "Saved this month" : "Billed from here this month"} value={sum(month.map((d) => ({ minor: d.amount, currency: d.currency })))} />
      <Kpi label={ours ? "Saved in all" : "Billed in all"} value={sum(done.map((d) => ({ minor: d.amount, currency: d.currency })))} note={done.length ? plural(done.length, "time") : ""} />
    </section>
    <Tabs value={tab} onPick={setTab} items={[["open", ours ? "You could save" : "Not billed", tips.length], ["done", "What came of it", done.length], ...(ours && can.seeMoney ? [["prices", "Compare prices", prices.length], ["buy", "Hire or buy", buys.length]] as ["prices" | "buy", string, number][] : [])]}><CurrencySeg value={showIn} onPick={setShowIn} /></Tabs>
    <div className="main">
      {tab === "open" && (tips.length ? <ul className="tips">{tips.map((t) => <li key={t.key}>
        <I name={ICON[t.kind]} tone={ours ? "red" : "yellow"} size={18} />
        <div className="grow min0"><b><Link href={t.href} className="quiet">{t.title}</Link></b><p className="m">{t.who}. {t.how}</p>{t.asked && <p className="s">Off-hire was asked for already.</p>}</div>
        <div className="tip-sum"><b>{show(t.perDay && ours ? t.perDay : t.amount, t.currency, showIn, rate)}</b><span className="s">{t.perDay && ours ? `a day, ${show(t.amount, t.currency, showIn, rate)} so far` : ours ? "too much" : "not billed"}</span></div>
        {t.pop && (ours ? can.rentals : can.money) ? <PopLink m={t.pop[0]} id={t.pop[1]} className="btn">{t.act}</PopLink> : <LinkBtn href={t.href}>{t.pop ? "Open" : t.act}</LinkBtn>}
      </li>)}</ul> : <Empty icon="check" title={ours ? "Nothing to save right now" : "Everything is billed"}>{ours ? "Hires past their date, long standby and bills that do not match show up here." : "Days on hire and signed job tickets that are on no invoice show up here."}</Empty>)}
      {tab === "done" && (done.length ? <div className="scroll"><table className="tbl wide two-line rows"><thead><tr><th style={{ width: "50%" }}>What was done</th><th style={{ width: "18%" }}>By</th><th style={{ width: "14%" }}>On</th><th className="r" style={{ width: "18%" }}>{ours ? "Saved" : "Billed"}</th></tr></thead>
        <tbody>{done.map((d) => <tr key={d.id}><th className="t">{d.href ? <Link href={d.href}>{d.title}</Link> : <b>{d.title}</b>}<span className="ph">{d.who}, {dm(d.on)}</span></th><td>{d.who}</td><td>{dm(d.on)}</td><td className="r v1"><b>{show(d.amount, d.currency, showIn, rate)}</b></td></tr>)}</tbody></table></div>
        : <Empty icon="history" title="Nothing here yet">{ours ? "When a hire on this list is ended or a bill is put right, the amount is kept here." : "When you bill something from this list, the amount is kept here."}</Empty>)}
      {tab === "prices" && (prices.length ? prices.map((p) => <section key={p.item} className="sec line"><Head title={p.item} />
        <div className="scroll"><table className="tbl end rows flush"><thead><tr><th style={{ width: "44%" }}>Contractor</th><th style={{ width: "18%" }}>Hire</th><th style={{ width: "18%" }}>From</th><th className="r" style={{ width: "20%" }}>Day rate</th></tr></thead>
          <tbody>{[...p.rows].sort((a, b) => (a.currency === b.currency ? a.rate - b.rate : 0)).map((r, n) => <tr key={r.contractorId}><th className="t"><Link href={`/contractors/${r.contractorId}`}>{r.who}</Link><span className="ph">{r.code}, {dm(r.on)}</span></th><td>{r.code}</td><td>{dm(r.on)}</td><td className="r v1"><b>{money(r.rate, r.currency)}</b>{n === 0 && p.rows.every((x) => x.currency === r.currency) && <> <Pill tone="green">Lowest</Pill></>}</td></tr>)}</tbody></table></div></section>)
        : <Empty icon="chart" title="Nothing to compare yet">Hire the same kind of item from two contractors, and their rates show side by side.</Empty>)}
      {tab === "buy" && (buys.length ? <div className="scroll"><table className="tbl wide two-line rows"><thead><tr><th style={{ width: "36%" }}>Hire</th><th className="r" style={{ width: "18%" }}>Cost so far</th><th className="r" style={{ width: "18%" }}>To buy one</th><th style={{ width: "28%", paddingLeft: 24 }}>Used of the price</th></tr></thead>
        <tbody>{buys.map((b) => <tr key={b.id}><th className="t"><Link href={`/rentals?id=${b.id}`}>{b.name}</Link><span className="s">{b.code}, {b.who}</span></th><td className="r v1"><b>{show(b.cost, b.currency, showIn, rate)}</b></td><td className="r v2">{show(b.price, b.currency, showIn, rate)}</td><td style={{ paddingLeft: 24 }}><div className="bar thin"><div className={b.pct >= 100 ? "red" : b.pct >= 75 ? "yellow" : undefined} style={{ width: `${Math.min(100, b.pct)}%` }} /></div><span className="s">{b.pct}%{b.daysLeft !== null ? `, past the price in ${plural(b.daysLeft, "day")}` : b.pct >= 100 ? ", buying would have cost less" : ""}</span></td></tr>)}</tbody></table></div>
        : <Empty icon="coins" title="No prices to compare with">Open a hire, choose Change details, and fill in what one costs to buy.</Empty>)}
    </div>
  </>;
}
