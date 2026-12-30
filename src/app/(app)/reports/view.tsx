"use client";
import Link from "next/link";
import type { ReportKey } from "@/db/schema";
import { useRefs } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Head, LinkBtn, openPop, PopLink } from "@/components/ui";
import { dm, local, dayOrToday } from "@/lib/dates";
import { plural } from "@/lib/format";
import { REPORTS } from "@/lib/reports";
import { EVERY } from "@/lib/schedule";

export function Reports({ list }: { list: { key: ReportKey; last: { on: string; by: string } | null }[] }) {
  const { today, schedules, people, can } = useRefs();
  const goesTo = (x: (typeof schedules)[number]) => x.goesTo ?? (x.recipients.length > 3 ? plural(x.recipients.length, "person", "people") : x.recipients.map((r) => people.find((p) => p.email === r)?.name ?? r).join(", "));
  const schedule = can.schedule && <PopLink m="schedule" className="btn">Schedule a report</PopLink>;
  return <>
    <Top title="Reports">{schedule}<LinkBtn href="/reports/preview" className="primary">Build a report</LinkBtn></Top>
    <section className="sec-table">
      <Head title="Ready-made reports" />
      <div className="scroll"><table className="tbl end rows" style={{ "--h": "56px" } as never}>
        <thead><tr><th style={{ width: "54%" }}>Report</th><th style={{ width: "22%" }}>Last made</th><th className="r" style={{ width: "24%" }}>Download</th></tr></thead>
        <tbody>{list.map(({ key, last }) => <tr key={key}><th className="nh t"><div><Link href={`/reports/preview?report=${key}`}>{REPORTS[key].title}</Link></div><div className="s">{REPORTS[key].about}</div>{last && <span className="ph">Last made {dayOrToday(last.on, today).replace(/^(Today|Yesterday)$/, (d) => d.toLowerCase())} by {last.by}</span>}</th><td>{last ? `${dayOrToday(last.on, today)}, ${last.by}` : <span className="m">Not made yet</span>}</td>
          <td className="r ln"><div className="two-btns"><a className="btn" href={`/api/reports?report=${key}&format=pdf`} aria-label={`${REPORTS[key].title}, PDF`}>PDF</a><a className="btn" href={`/api/reports?report=${key}&format=excel`} aria-label={`${REPORTS[key].title}, Excel`}>Excel</a></div></td></tr>)}</tbody>
      </table></div>
    </section>
    <section className="sec-table">
      <div style={{ marginBottom: 6 }}><Head title="Sent automatically">{schedule}</Head></div>
      {schedules.length ? <div className="scroll"><table className="tbl end rows" style={{ "--h": "56px" } as never}>
        <thead><tr><th style={{ width: "30%" }}>Report</th><th style={{ width: "24%" }}>When</th><th style={{ width: "26%" }}>Goes to</th><th style={{ width: "10%" }}>Format</th><th className="r" style={{ width: "10%" }}>Next</th></tr></thead>
        <tbody>{schedules.map((x) => { const next = local(x.nextAt).date; return <tr key={x.id} className={can.schedule ? "go" : undefined} onClick={() => can.schedule && openPop("schedule", { id: x.id })}><th className="t">{can.schedule ? <button className="row-btn" onClick={(e) => { e.stopPropagation(); openPop("schedule", { id: x.id }); }}>{REPORTS[x.report].title}</button> : <b>{REPORTS[x.report].title}</b>}<span className="ph">{EVERY[x.every]}, {x.time}</span><span className="ph">To {goesTo(x)}</span></th><td>{EVERY[x.every]}, {x.time}</td><td>{goesTo(x)}</td><td className="v2 s">{x.formats.join(", ")}</td><td className="r v1">{next === today ? "Today" : dm(next)}</td></tr>; })}</tbody>
      </table></div> : <Empty icon="chart" title="Nothing is sent automatically">Pick a report and who should get it, and Loadline emails it on time.</Empty>}
    </section>
  </>;
}
