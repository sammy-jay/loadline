"use client";
import Link from "next/link";
import { useState } from "react";
import type { Decision } from "@/data/decisions";
import { Top } from "@/components/top";
import { useRefs } from "@/components/live";
import { Icon } from "@/components/icons";
import { RigArt, VesselArt, YardArt } from "@/components/scenes";
import { Head, I, KV, LinkBtn, Log, Pill, PopLink } from "@/components/ui";

export type OverviewData = {
  title: string; needs: Decision[]; days: string[]; weeks: { label: string; chips: { col: number; span: number; text: string; tone: string; href: string }[] }[];
  yard: { name: string; lines: string[] } | null; field: { name: string; ago: string; minimum: string } | null;
  ship: { id: number; vessel: string; note: string; port: string; at: number } | null;
  owed: { total: string; parts: number[]; text: string[] } | null; today: { time: string; text: string; ahead: boolean }[];
};

export function Overview({ data }: { data: OverviewData }) {
  const { can, stock, rentals, contractors } = useRefs();
  const { yard, field, ship, owed } = data;
  const [all, setAll] = useState(false);
  const needs = all || data.needs.length <= 6 ? data.needs : data.needs.slice(0, 5);
  const left = ship ? 72 - 51.5 * ship.at : 0;
  const act = (d: Decision) => (d.modal === "off-hire" ? can.rentals : d.modal === "payment" ? can.money : d.modal ? can.ago : true);
  return <>
    <Top title={data.title}>{can.rentals && <PopLink m="add-rental" className="btn primary"><Icon name="plus" size={14} />Add rental</PopLink>}</Top>
    <section className="scene" aria-label="Where things are now" style={{ "--ship": `${left}%`, "--t": ship ? 1 - ship.at : 0 } as never}>
      <div className="sea" />
      {ship && <div className="wake" />}
      {yard && <div className="s-yard"><YardArt /></div>}
      {field && <div className="s-rig"><RigArt /></div>}
      {ship && <div className="s-ship"><VesselArt /></div>}
      {yard && <div className="s-at"><Link href="/inventory" className="place">{yard.name}</Link>{yard.lines.map((l) => <div key={l} className="s">{l}</div>)}</div>}
      {field && <div className="s-to"><Link href="/ago" className="place">{field.name}</Link><div className="s">{field.ago}</div><div className="s red">{field.minimum}</div></div>}
      {ship && <div className="s-name"><Link href={`/backload/${ship.id}`} className="place">{ship.vessel}</Link><div className="s" style={{ color: "#3d5567" }}>{ship.note}</div></div>}
      {ship && can.sign && <div className="scene-act"><PopLink m="receive" id={ship.id} className="btn">Receive at {ship.port}</PopLink></div>}
    </section>
    <div className="split">
      <div className="main">
        <section className="sec line">
          <Head title="Needs a decision"><span className="m">{data.needs.length || ""}</span></Head>
          {data.needs.length ? <div className="scroll"><table className="tbl end two-line needs">
            <thead className="sr"><tr><th>What</th><th>When</th><th>Amount</th><th>What to do</th></tr></thead>
            <tbody>{needs.map((d) => (
              <tr key={d.key}><th><span className="with-i"><I name={d.icon} tone={d.tone} /><span><b>{d.title}</b><span className="s">{d.who}</span></span></span></th><td><Pill tone={d.tone}>{d.pill}</Pill></td><td className="r"><b>{d.amount}</b></td>
                <td className="r">{d.modal && act(d) ? <PopLink m={d.modal} id={d.id}>{d.act}</PopLink> : d.href ? <Link href={d.href}>{d.act}</Link> : null}</td></tr>
            ))}</tbody></table>{needs.length < data.needs.length && <button className="link more-link" onClick={() => setAll(true)}>Show all {data.needs.length}</button>}</div>
            : <div style={{ padding: "8px 0 14px" }} className="m">{stock.length || rentals.length || contractors.length ? "Nothing needs you right now." : <>
              <b style={{ display: "block", color: "var(--ink)" }}>Bring in what you already have</b>Start with the Excel sheets you keep today, or add records one by one.
              <div className="acts"><LinkBtn href="/import" className="primary">Import from Excel</LinkBtn><LinkBtn href="/settings">Add sites and tanks</LinkBtn><LinkBtn href="/team">Invite people</LinkBtn></div></>}</div>}
        </section>
        <section className="sec">
          <Head title="Next two weeks"><Link href="/calendar">Calendar</Link></Head>
          <div className="scroll"><div className="weeks">
            <div className="weeks-head"><span />{data.days.map((d, n) => <span key={d} className={n ? undefined : "now"}>{d}</span>)}</div>
            {data.weeks.map((w) => <div key={w.label} className="weeks-row"><b>{w.label}</b>{w.chips.map((c) => <Link key={`${c.col}${c.text}`} href={c.href} title={c.text} className={`chip ${c.tone}`} style={{ gridColumn: `${c.col} / span ${c.span}`, gridRow: 1, marginRight: 4 }}>{c.text}</Link>)}</div>)}
          </div></div>
        </section>
      </div>
      <aside className="aside" style={{ "--w": "262px" } as never}>
        {owed && <section>
          <Head title="Owed"><Link href="/service-charges">Open</Link></Head>
          <div style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.2 }}>{owed.total}</div>
          {owed.parts.some(Boolean) && <div className="split-bar" style={{ margin: "10px 0 6px" }}>{owed.parts.map((p, n) => p > 0 && <div key={n} className={["red", "yellow", ""][n]} style={{ flex: `${p} 1 0` }} />)}</div>}
          <KV k={<><span className="dot red" />Late</>}>{owed.text[0]}</KV><KV k={<><span className="dot yellow" />In 7 days</>}>{owed.text[1]}</KV><KV k={<><span className="dot" />Later</>}>{owed.text[2]}</KV>
        </section>}
        <section>
          <Head title="Today"><Link href="/activity">Activity log</Link></Head>
          {data.today.map((e, n) => <Log key={n} when={e.time} hollow={e.ahead}>{e.text}</Log>)}
          {!data.today.length && <p className="m">Nothing yet today.</p>}
        </section>
      </aside>
    </div>
  </>;
}
