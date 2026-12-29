"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  const router = useRouter();
  const goesTo = (x: (typeof schedules)[number]) => x.goesTo ?? (x.recipients.length > 3 ? plural(x.recipients.length, "person", "people") : x.recipients.map((r) => people.find((p) => p.email === r)?.name ?? r).join(", "));
  const schedule = can.schedule && <PopLink m="schedule" className="btn">Schedule a report</PopLink>;
  // The list shows who made it last, so it is read again once the download has started.
  const again = () => setTimeout(() => router.refresh(), 2500);
  return <>
    <Top title="Reports">{schedule}<LinkBtn href="/reports/preview" className="primary">Build a report</LinkBtn></Top>
    <section className="sec-table">
      <Head title="Ready-made reports" />
      <div className="scroll"><table className="tbl end" style={{ "--h": "56px" } as never}>
        <thead><tr><th style={{ width: "54%" }}>Report</th><th style={{ width: "22%" }}>Last made</th><th className="r" style={{ width: "24%" }}>Download</th></tr></thead>
        <tbody>{list.map(({ key, last }) => <tr key={key}><th className="nh"><div><Link href={`/reports/preview?report=${key}`}>{REPORTS[key].title}</Link></div><div className="s">{REPORTS[key].about}</div></th><td>{last ? `${dayOrToday(last.on, today)}, ${last.by}` : <span className="m">Not made yet</span>}</td>
          <td className="r"><div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}><a className="btn" href={`/api/reports?report=${key}&format=pdf`} aria-label={`${REPORTS[key].title}, PDF`} onClick={again}>PDF</a><a className="btn" href={`/api/reports?report=${key}&format=excel`} aria-label={`${REPORTS[key].title}, Excel`} onClick={again}>Excel</a></div></td></tr>)}</tbody>
      </table></div>
    </section>
    <section className="sec-table">
      <div style={{ marginBottom: 6 }}><Head title="Sent automatically">{schedule}</Head></div>
      {schedules.length ? <div className="scroll"><table className="tbl end" style={{ "--h": "56px" } as never}>
        <thead><tr><th style={{ width: "30%" }}>Report</th><th style={{ width: "24%" }}>When</th><th style={{ width: "26%" }}>Goes to</th><th style={{ width: "10%" }}>Format</th><th className="r" style={{ width: "10%" }}>Next</th></tr></thead>
        <tbody>{schedules.map((x) => { const next = local(x.nextAt).date; return <tr key={x.id} className={can.schedule ? "go" : undefined} onClick={() => can.schedule && openPop("schedule", { id: x.id })}><th>{can.schedule ? <button className="row-btn" onClick={(e) => { e.stopPropagation(); openPop("schedule", { id: x.id }); }}>{REPORTS[x.report].title}</button> : <b>{REPORTS[x.report].title}</b>}</th><td>{EVERY[x.every]}, {x.time}</td><td>{goesTo(x)}</td><td>{x.formats.join(", ")}</td><td className="r">{next === today ? "Today" : dm(next)}</td></tr>; })}</tbody>
      </table></div> : <Empty title="Nothing is sent automatically">Pick a report and who should get it, and Loadline emails it on time.</Empty>}
    </section>
  </>;
}
