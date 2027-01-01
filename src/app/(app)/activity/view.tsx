"use client";
import { APP_NAMES } from "@/lib/app";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useRefs } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Find, I, LinkBtn, matches, Pill, PopLink, Seg, useChoice } from "@/components/ui";
import { addDays, when } from "@/lib/dates";
import { num } from "@/lib/format";
import { words } from "@/lib/sides";

type Row = { id: number; at: string; who: string; whoSub: string; title: string; sub: string; before: string | null; after: string | null; kind: string; area: string; tone: string | null };
const AREAS = { in: ["Rentals", "Inventory", "AGO tracker", "Backload", "Requests", "Payments", "Contractors", "Team", "Files", "Reports", "Settings"], out: ["Rentals", "Equipment", "Job tickets", "Quotes", "Payments", "Contractors", "Team", "Files", "Reports", "Settings"] };
const cell = (x: string | null) => (x === null || x === "None" ? <span className="m">{x}</span> : x);

export function Activity({ rows, days, from, to, full }: { rows: Row[]; days: string; from: string; to: string; full: boolean }) {
  const { today, people, side } = useRefs();
  const router = useRouter();
  const [find, setFind] = useChoice<string>("q", "");
  const [who, setWho] = useChoice<string>("who", "");
  const [area, setArea] = useChoice<string>("area", "");
  const [kind, setKind] = useChoice<string>("kind", "");
  const [most, setMost] = useState(100);
  const go = (p: Record<string, string>) => { const u = new URL(window.location.href); for (const k of ["days", "from", "to"]) u.searchParams.delete(k); for (const [k, v] of Object.entries(p)) if (v) u.searchParams.set(k, v); router.replace(`${u.pathname}${u.search}`); };
  const list = rows.filter((a) => (!who || a.who === who) && (!area || a.area === area) && (!kind || a.kind === kind) && matches(find, a.who, a.whoSub, a.title, a.sub, a.before, a.after));
  const names = [...new Set([...people.map((p) => p.name), ...rows.map((a) => a.who).filter((n) => !APP_NAMES.includes(n) && n !== "Unknown")])];
  return <>
    <Top title="Activity log"><LinkBtn href={`/reports/preview?parts=activity&from=${from}&to=${to}`}>Export</LinkBtn></Top>
    <section className="sec-row">
      <Find label="Search by person, record, serial or waybill" value={find} onChange={setFind} style={{ flex: "1 1 240px" }} />
      <select aria-label="Person" className="input low" style={{ width: 170 }} value={who} onChange={(e) => setWho(e.target.value)}><option value="">Everyone</option>{names.map((n) => <option key={n}>{n}</option>)}</select>
      <select aria-label="Area" className="input low" style={{ width: 160 }} value={area} onChange={(e) => setArea(e.target.value)}><option value="">All areas</option>{AREAS[side].map((n) => <option key={n} value={n}>{n === "Rentals" ? "Hires" : n === "Contractors" ? words(side).parties : n}</option>)}</select>
      <select aria-label="Dates" className="input low" style={{ width: 160 }} value={days} onChange={(e) => go(e.target.value === "pick" ? { from: addDays(today, -90), to: today } : { days: e.target.value === "30" ? "" : e.target.value })}><option value="30">Last 30 days</option><option value="1">Today</option><option value="7">Last 7 days</option><option value="pick">Choose dates</option></select>
      {days === "pick" && <><input type="date" aria-label="From" className="input low" style={{ width: 130 }} value={from} max={to} onChange={(e) => e.target.value && go({ from: e.target.value, to })} /><input type="date" aria-label="To" className="input low" style={{ width: 130 }} value={to} min={from} max={today} onChange={(e) => e.target.value && go({ from, to: e.target.value })} /></>}
    </section>
    <section className="sec-row"><div className="scroll slide"><Seg label="Kind of change" value={kind} onPick={setKind} items={[["", "All changes"], ["added", "Added"], ["changed", "Changed"], ["removed", "Removed"], ["signin", "Sign-ins"], ["automatic", "Automatic"]]} /></div></section>
    {list.length ? <section className="sec-table"><div className="scroll"><table className="tbl end rows" style={{ "--h": "56px", minWidth: 900 } as never}>
      <thead><tr><th style={{ width: "15%" }}>When</th><th style={{ width: "19%" }}>Who</th><th style={{ width: "28%" }}>What changed</th><th style={{ width: "15%" }}>Before</th><th style={{ width: "15%" }}>After</th><th className="r" style={{ width: "8%" }}><span className="sr">Details</span></th></tr></thead>
      <tbody>{list.slice(0, most).map((a) => <tr key={a.id} className="go-ph"><th>{when(a.at, today)}</th><td><b style={{ display: "block" }}>{a.who}</b><div className="s">{a.whoSub}</div></td><td className="t"><b style={{ display: "block" }} className={a.tone === "red" ? "red" : undefined}>{a.title}</b><div className="s">{a.sub}</div>{(a.before || a.after) && <span className="ph change">{a.before && a.before !== "None" ? `${a.before} → ` : ""}{a.after ?? "Nothing"}</span>}<span className="ph">{a.who}, {when(a.at, today)}</span></td><td>{cell(a.before)}</td><td>{a.tone === "red" && a.after ? <Pill tone="red">{a.after}</Pill> : cell(a.after)}</td><td className="r cover"><PopLink m="activity" id={a.id} aria-label={`Details of ${a.title}`}>Details</PopLink></td></tr>)}</tbody></table></div>
      {list.length > most && <button className="btn" style={{ marginTop: 12 }} onClick={() => setMost(most + 200)}>Show more, {num(list.length - most)} left</button>}</section>
      : <Empty icon="history" title={find || who || area || kind ? "Nothing matches" : "Nothing happened in these days"}>{(find || who || area || kind) && "Try fewer words, or look at more days."}</Empty>}
    <section className="strip grey"><I name="check" /><p><b>This log cannot be edited or deleted.</b> {full ? `Only the newest ${num(rows.length)} entries are shown. Choose fewer days to see the rest.` : "Corrections are added as new entries."}</p></section>
  </>;
}
