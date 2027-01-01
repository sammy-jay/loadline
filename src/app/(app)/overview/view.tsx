"use client";
import Link from "next/link";
import { useState } from "react";
import type { Decision } from "@/data/decisions";
import { Top } from "@/components/top";
import { useRefs } from "@/components/live";
import { Icon } from "@/components/icons";
import { RigArt, VesselArt, YardArt } from "@/components/scenes";
import { Start, useHide, useSteps } from "./start";
import { Head, I, Kpi, KV, Log, Pill, PopLink } from "@/components/ui";
import { plural } from "@/lib/format";
import { words } from "@/lib/sides";

export type OverviewData = {
  companyId: number; startHidden: boolean; title: string; needs: Decision[]; days: string[]; weeks: { label: string; chips: { col: number; span: number; text: string; tone: string; href: string }[] }[]; agenda: { day: number; kind: string; text: string; tone: string; href: string }[];
  yard: { name: string; lines: string[] } | null; field: { name: string; ago: string; minimum: string } | null;
  ship: { id: number; vessel: string; note: string; port: string; at: number } | null;
  out: { income: string | null; tips: { key: string; title: string; who: string; amount: string }[]; unbilled: string | null; gear: { all: number; out: number; free: { id: number; name: string; code: string }[] } | null } | null;
  save: { perDay: string; n: number } | null;
  owed: { total: string; parts: number[]; text: string[] } | null; today: { time: string; text: string; ahead: boolean }[];
};

export function Overview({ data }: { data: OverviewData }) {
  const { can, side, pages, stock, rentals, contractors, equipment } = useRefs(), ours = side === "in";
  const steps = useSteps(), fresh = !stock.length && !rentals.length && !contractors.length && !equipment.length;
  const [hidden, hide] = useHide(data.companyId, data.startHidden);
  const starting = steps.some((x) => !x.done) && (fresh || !hidden);
  const { yard, field, ship, owed } = data;
  const [all, setAll] = useState(false);
  const needs = all || data.needs.length <= 6 ? data.needs : data.needs.slice(0, 5);
  const left = ship ? 72 - 51.5 * ship.at : 0;
  const need: Record<string, boolean> = { "off-hire": can.rentals, "share-or-message": can.rentals, answer: can.rentals, payment: can.money, chase: can.money, bill: can.moneyFull, decide: can.approve, "ago-in": can.ago, query: can.ago };
  const act = (d: Decision) => !d.modal || !!need[d.modal];
  return <>
    <Top title={data.title}>{can.rentals && <PopLink m="add-rental" className="btn primary"><Icon name="plus" size={14} />Add hire</PopLink>}</Top>
    {ours ? <section className="scene" aria-label="Where things are now" style={{ "--ship": `${left}%`, "--t": ship ? 1 - ship.at : 0, "--act": left > 38 ? "150px" : `calc(${left}% + 190px)` } as never}>
      <div className="sea" />
      {ship && <div className="wake" />}
      {yard && <div className="s-yard"><YardArt /></div>}
      {field && <div className="s-rig"><RigArt /></div>}
      {ship && <div className="s-ship"><VesselArt /></div>}
      {yard && <div className="s-at"><Link href="/inventory" className="place">{yard.name}</Link>{yard.lines.map((l) => <div key={l} className="s">{l}</div>)}</div>}
      {field && <div className="s-to"><Link href="/ago" className="place">{field.name}</Link><div className="s">{field.ago}</div><div className="s red">{field.minimum}</div></div>}
      {ship && <div className="s-name"><Link href={`/backload/${ship.id}`} className="place">{ship.vessel}</Link><div className="s" style={{ color: "#3d5567" }}>{ship.note}</div></div>}
      {ship && can.sign && <div className="scene-act"><PopLink m="receive" id={ship.id} className="btn">Receive at {ship.port}</PopLink></div>}
    </section> : !fresh && data.out && <section className="kpis">
      {owed && <Kpi label="Owed to you" value={owed.total} note={owed.parts[0] ? `${owed.text[0]} late` : ""} bad={owed.parts[0] > 0} />}
      {data.out.unbilled && <Kpi label="Not billed yet" value={data.out.unbilled} bad={data.out.tips.length > 0} />}
      {data.out.gear && pages.includes("equipment") && <Kpi label="Equipment out" value={`${data.out.gear.out} of ${data.out.gear.all}`} note={data.out.gear.free.length ? `${data.out.gear.free.length} free` : ""} />}
      {data.out.income && <Kpi label="Earning a day" value={data.out.income} />}
    </section>}
    <div className="split">
      <div className="main">
        {starting && <Start steps={steps} onHide={fresh ? undefined : hide} />}
        {!(starting && fresh) && <><section className="sec line">
          <Head title="Needs a decision"><span className="m">{data.needs.length || ""}</span></Head>
          {data.needs.length ? <div className="scroll"><table className="tbl end two-line needs rows">
            <thead className="sr"><tr><th>What</th><th>When</th><th>Amount</th><th>What to do</th></tr></thead>
            <tbody>{needs.map((d) => (
              <tr key={d.key}><th className="t"><span className="with-i"><I name={d.icon} tone={d.tone} /><span><b>{d.title}</b><span className="s">{d.who}</span></span></span></th><td className="v1"><Pill tone={d.tone}>{d.pill}</Pill></td><td className="r need-n"><b>{d.amount}</b></td>
                <td className="r v2">{d.modal && act(d) ? <PopLink m={d.modal} id={d.id}>{d.act}</PopLink> : d.href ? <Link href={d.href}>{d.act}</Link> : null}</td></tr>
            ))}</tbody></table>{needs.length < data.needs.length && <button className="link more-link" onClick={() => setAll(true)}>Show all {data.needs.length}</button>}</div>
            : <div style={{ padding: "8px 0 14px" }} className="m">Nothing needs you right now.</div>}
        </section>
        <section className="sec">
          <Head title="Next two weeks"><Link href="/calendar">Calendar</Link></Head>
          <Agenda data={data} />
          <div className="scroll wide-only"><div className="weeks">
            <div className="weeks-head"><span />{data.days.map((d, n) => <span key={d} className={n ? undefined : "now"}>{d}</span>)}</div>
            {data.weeks.map((w) => <div key={w.label} className="weeks-row"><b>{w.label}</b>{w.chips.map((c) => <Link key={`${c.col}${c.text}`} href={c.href} title={c.text} className={`chip ${c.tone}`} style={{ gridColumn: `${c.col} / span ${c.span}`, gridRow: 1, marginRight: 4 }}>{c.text}</Link>)}</div>)}
          </div></div>
        </section></>}
      </div>
      <aside className="aside" style={{ "--w": "262px" } as never}>
        {data.save && <section><Head title="You could save"><Link href="/savings">See how</Link></Head><div className="big" style={{ fontSize: 20 }}>{data.save.perDay} a day</div><p className="s">On {plural(data.save.n, "hire")} past the date or on long standby.</p></section>}
        {data.out && data.out.tips.length > 0 && <section><Head title="Not billed yet"><Link href="/savings">Open</Link></Head>{data.out.tips.map((t) => <KV key={t.key} k={<span className="clip">{t.who}</span>}>{t.amount}</KV>)}</section>}
        {data.out?.gear && data.out.gear.free.length > 0 && pages.includes("equipment") && <section><Head title="Free to hire out"><Link href="/equipment">Equipment</Link></Head>{data.out.gear.free.slice(0, 5).map((e) => <KV key={e.id} k={<Link href={`/equipment?id=${e.id}`}>{e.name}</Link>}>{e.code}</KV>)}</section>}
        {owed && !fresh && ours && <section>
          <Head title={words(side).owed}><Link href="/service-charges">Open</Link></Head>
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

/** On a phone the two weeks read as a list, one day after another. */
function Agenda({ data }: { data: OverviewData }) {
  const days = data.days.map((label, n) => ({ label, own: data.agenda.filter((c) => c.day === n) })).filter((d) => d.own.length);
  if (!days.length) return <p className="m ph agenda-none">Nothing is planned for the next two weeks.</p>;
  return <ol className="agenda ph">{days.map((d) => <li key={d.label} className={d.label === "Today" ? "now" : undefined}><b>{d.label}</b><div>{d.own.map((c, n) => <Link key={n} href={c.href}><i className={`chip ${c.tone}`} /><span className="grow">{c.text}</span><span className="s">{c.kind}</span></Link>)}</div></li>)}</ol>;
}
