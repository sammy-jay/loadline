"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { useState } from "react";
import { Head, I, Kpi, Log } from "@/components/ui";
import { dayNumber, dm, dMonth, local, wdm, weekday } from "@/lib/dates";
import { num, plural } from "@/lib/format";
import { useOwner } from "@/owner/ui/live";
import { LastSeen, StatePill } from "@/owner/ui/parts";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

/** A round number at or above the highest bar, in four even steps. */
function scale(most: number) { const at = Math.max(most, 4) / 4; return [1, 2, 2.5, 5, 10].map((n) => n * 10 ** Math.floor(Math.log10(at))).find((n) => n >= at && Number.isInteger(n))! * 4; }

export function Overview({ figures: f, needs, days, newest, log }: ViewOf<"overview">) {
  const { shell: { today } } = useOwner(), [all, setAll] = useState(false), some = all || needs.length <= 6 ? needs : needs.slice(0, 5);
  const total = days.reduce((n, d) => n + d.n, 0), axis = scale(Math.max(...days.map((d) => d.n)));
  return <>
    <OwnerTop title={`${weekday(today)} ${dMonth(today)}`} sub={`Every company on ${APP_NAME}`} />
    <section className="kpis">
      <Kpi label="Companies" value={num(f.companies)} note={f.paused ? `${f.paused} paused` : f.fresh ? `${f.fresh} joined in 30 days` : ""} />
      <Kpi label="People" value={num(f.people)} note={`${num(f.week)} seen this week`} />
      <Kpi label="Online now" value={num(f.online)} note={f.online ? `in ${plural(f.onlineAt, "company", "companies")}` : ""} />
      <Kpi label="Changes recorded" value={num(total)} note="in 30 days" />
    </section>
    <div className="split">
      <div className="main">
        <section className="sec line">
          <Head title="Needs you"><span className="m">{needs.length || ""}</span></Head>
          {needs.length ? <ul className="own-needs">{some.map((n) => <li key={n.key}><I name={n.icon} tone={n.tone} size={17} /><span className="grow min0"><b>{n.title}</b><span className="s">{n.sub}</span></span><Link href={n.href} className="btn" aria-label={`${n.go}: ${n.title}`}>{n.go}</Link></li>)}</ul> : <p className="m" style={{ padding: "8px 0 14px" }}>Nothing needs you right now.</p>}
          {some.length < needs.length && <button className="link more-link" onClick={() => setAll(true)}>Show all {needs.length}</button>}
        </section>
        <section className="sec">
          <Head title={`How much ${APP_NAME} is used`} />
          <p className="m">Changes people recorded each day, over all companies.</p>
          {total ? <div className="own-chart"><div className="use-chart" role="img" aria-label={`Changes recorded each day. ${days.map((d) => `${wdm(d.on)} ${num(d.n)}`).join(", ")}`}>
            {[4, 3, 2, 1, 0].map((n) => <div key={n} className="rule" style={{ bottom: `${n * 25}%` }}><span>{num((axis / 4) * n)}</span></div>)}
            <div className="bars">{days.map((d) => <div key={d.on}><i className={d.on === today ? "today" : undefined} style={{ height: `${(d.n / axis) * 100}%` }} /><span className="tip"><b>{plural(d.n, "change")}</b>{wdm(d.on)}{d.on === today ? ", so far" : ""}<br />{d.companies ? plural(d.companies, "company", "companies") : "Nobody"}</span></div>)}</div>
          </div><div className="use-days">{days.map((d, n) => <span key={d.on}>{n === 0 || dayNumber(d.on) === 1 ? dm(d.on) : dayNumber(d.on)}</span>)}</div></div> : <p className="own-none">Nothing recorded in the last 30 days.</p>}
        </section>
      </div>
      <aside className="aside">
        <section><Head title="Newest companies"><Link href="/owner/companies">See all</Link></Head>
          {newest.map((c) => <Link key={c.id} href={`/owner/companies/${c.id}`} className="own-new"><span className="grow min0"><b className="clip">{c.name}</b><span className="s"><LastSeen at={c.lastAt} online={!!c.online} never="Nobody has signed in" /></span></span><StatePill state={c.state} /></Link>)}
          {!newest.length && <p className="m">No company has set up yet.</p>}</section>
        <section><Head title="Done by owners"><Link href="/owner/log">Owner log</Link></Head>
          {log.map((x) => { const at = local(x.at); return <Log key={x.id} when={at.date === today ? at.time : dm(at.date)}>{x.title}</Log>; })}
          {!log.length && <p className="m">Nothing yet.</p>}</section>
      </aside>
    </div>
  </>;
}
