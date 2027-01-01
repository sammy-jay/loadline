"use client";
import Link from "next/link";
import { useRefs } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Head, LinkBtn, openPop, PopLink } from "@/components/ui";
import { addMonths, dm, local, dayOrToday, monthName } from "@/lib/dates";
import { money, num, plural } from "@/lib/format";
import { reportOf } from "@/lib/reports";
import { APP_NAME } from "@/lib/app";
import type { ViewData } from "@/data/views";
import { EVERY } from "@/lib/schedule";

export function Reports({ list, ahead, runsOut }: ViewData<"reports">) {
  const { today, schedules, people, can, side, sites } = useRefs();
  const goesTo = (x: (typeof schedules)[number]) => x.goesTo ?? (x.recipients.length > 3 ? plural(x.recipients.length, "person", "people") : x.recipients.map((r) => people.find((p) => p.email === r)?.name ?? r).join(", "));
  const schedule = can.schedule && <PopLink m="schedule" className="btn">Schedule a report</PopLink>;
  return <>
    <Top title="Reports">{schedule}<LinkBtn href="/reports/preview" className="primary">Build a report</LinkBtn></Top>
    {(ahead.some((a) => a.hires > 0) || runsOut.length > 0) && <section className="sec ahead"><Head title="What is ahead"><Link href="/reports/preview?report=ahead">How this is worked out</Link></Head>
      <div className="ahead-sums">{ahead.map((a, n) => <div key={a.month}><span className="s">{side === "in" ? "Likely hire bill" : "Likely hire income"}, {monthName(a.month)}</span><b className="big">{a.cost.map((c) => money(c.amount, c.currency)).join(" + ") || "Nothing"}</b><span className="s">{n === 0 && a.cost.some((c) => c.sure) ? `${a.cost.map((c) => money(c.sure, c.currency)).join(" + ")} up to today` : `from ${plural(a.hires, "hire")}`}</span></div>)}</div>
      {runsOut.length > 0 && <ul className="plain">{runsOut.slice(0, 4).map((x) => <li key={x.id}><span className="grow min0"><Link href={`/inventory?id=${x.id}`}>{x.name}</Link><span className="s">{sites.find((s) => s.id === x.siteId)?.name}, {num(x.onHand)} left, about {num(x.perWeek, 1)} a week</span></span><b>{x.days <= 0 ? "Runs out today" : `Runs out about ${dm(x.on)}`}</b></li>)}</ul>}
    </section>}
    <section className="sec-table">
      <Head title="Ready-made reports" />
      <div className="scroll"><table className="tbl end rows" style={{ "--h": "56px" } as never}>
        <thead><tr><th style={{ width: "54%" }}>Report</th><th style={{ width: "22%" }}>Last made</th><th className="r" style={{ width: "24%" }}>Download</th></tr></thead>
        <tbody>{list.map(({ key, last }) => <tr key={key}><th className="nh t"><div><Link href={`/reports/preview?report=${key}`}>{reportOf(key, side).title}</Link></div><div className="s">{reportOf(key, side).about}</div>{last && <span className="ph">Last made {dayOrToday(last.on, today).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())} by {last.by}</span>}</th><td>{last ? `${dayOrToday(last.on, today)}, ${last.by}` : <span className="m">Not made yet</span>}</td>
          <td className="r ln"><div className="two-btns"><a className="btn" href={`/api/reports?report=${key}&format=pdf`} aria-label={`${reportOf(key, side).title}, PDF`}>PDF</a><a className="btn" href={`/api/reports?report=${key}&format=excel`} aria-label={`${reportOf(key, side).title}, Excel`}>Excel</a></div></td></tr>)}
          {can.seeMoney && <tr><th className="nh t"><div className="b">For your accounts</div><div className="s">This month's {side === "in" ? "bills" : "invoices"} and payments, one line each, for your accounting program</div></th><td className="m">Every time it is opened</td><td className="r ln"><div className="two-btns"><a className="btn" href={`/api/accounts?period=${addMonths(today, -1).slice(0, 7)}`}>Last month</a><a className="btn" href="/api/accounts">This month</a></div></td></tr>}</tbody>
      </table></div>
    </section>
    <section className="sec-table">
      <div style={{ marginBottom: 6 }}><Head title="Sent automatically">{schedule}</Head></div>
      {schedules.length ? <div className="scroll"><table className="tbl end rows" style={{ "--h": "56px" } as never}>
        <thead><tr><th style={{ width: "30%" }}>Report</th><th style={{ width: "24%" }}>When</th><th style={{ width: "26%" }}>Goes to</th><th style={{ width: "10%" }}>Format</th><th className="r" style={{ width: "10%" }}>Next</th></tr></thead>
        <tbody>{schedules.map((x) => { const next = local(x.nextAt).date; return <tr key={x.id} className={can.schedule ? "go" : undefined} onClick={() => can.schedule && openPop("schedule", { id: x.id })}><th className="t">{can.schedule ? <button className="row-btn" onClick={(e) => { e.stopPropagation(); openPop("schedule", { id: x.id }); }}>{reportOf(x.report, x.side).title}</button> : <b>{reportOf(x.report, x.side).title}</b>}<span className="ph">{EVERY[x.every]}, {x.time}</span><span className="ph">To {goesTo(x)}</span></th><td>{EVERY[x.every]}, {x.time}</td><td>{goesTo(x)}</td><td className="v2 s">{x.formats.join(", ")}</td><td className="r v1">{next === today ? "Today" : dm(next)}</td></tr>; })}</tbody>
      </table></div> : <Empty icon="chart" title="Nothing is sent automatically">Pick a report and who should get it, and {APP_NAME} emails it on time.</Empty>}
    </section>
  </>;
}
