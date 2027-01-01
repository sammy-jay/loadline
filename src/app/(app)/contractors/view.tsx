"use client";
import Link from "next/link";
import { useState } from "react";
import type { Currency } from "@/db/schema";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { CurrencySeg, Empty, Find, Head, Kpi, matches, Pill, PopLink, Tabs, useChoice, type Tone } from "@/components/ui";
import { dueState } from "@/lib/calc";
import { duePill } from "@/lib/due";
import { dMonth } from "@/lib/dates";
import { words } from "@/lib/sides";
import { convert, money, plural, show, total, type ShowIn } from "@/lib/format";

type Row = { id: number; name: string; shortName: string; service: string; contractNo: string; currency: Currency; onHire: number; balance: number; dueOn: string | null; papers: { tone: Tone; label: string } };
type Chase = { id: number; name: string; who: string; expiresOn: string | null; state: string; asked: boolean; tone: Tone; label: string };
export function Contractors({ rows, chase }: { rows: Row[]; chase: Chase[] }) {
  const { refs: { today, company, can, user, side: mine }, act } = useLive(), w = words(mine), out = mine === "out", party = w.party.toLowerCase();
  const [showIn, setShowIn] = useChoice<ShowIn>("money", "billed");
  const [tab, setTab] = useChoice<"all" | "late" | "papers">("tab", "all");
  const [side, setSide] = useChoice<"" | "open">("side", "");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const rate = company.fxRate, to = showIn === "NGN" ? "NGN" : "USD";
  const late = rows.filter((c) => dueState(c.balance, c.dueOn, today).key === "late"), papers = rows.filter((c) => c.papers.tone === "red" || c.papers.tone === "yellow");
  const list = { all: rows, late, papers }[tab].filter((c) => matches(find, c.name, c.service, c.contractNo));
  const owed = rows.filter((c) => c.balance > 0).map((c) => ({ ...c, worth: Math.round(convert(c.balance, c.currency, to, rate) / 100) * 100 })).sort((a, b) => b.worth - a.worth);
  const ask = chase.filter((p) => !p.asked), send = user.role !== "Viewer" && user.role !== "Field";
  return <>
    <Top title={w.parties}>{can.money && <PopLink m="add-contractor" className="btn primary"><Icon name="plus" size={14} />Add {party}</PopLink>}</Top>
    <section className="kpis">
      <Kpi label={w.parties} value={rows.length} /><Kpi label="With items on hire" value={rows.filter((c) => c.onHire).length} />
      {can.seeMoney && <Kpi label={w.owed} value={total(owed.map((c) => ({ minor: c.balance, currency: c.currency })), to, rate)} />}<Kpi label="Papers to chase" value={chase.length} bad={chase.length > 0} />
    </section>
    <Tabs value={tab} onPick={setTab} items={[["all", "All", rows.length], ...(can.seeMoney ? [["late", "Late payment", late.length] as ["late", string, number]] : []), ["papers", "Papers", papers.length]]}><Find label="Name, service, contract" value={find} onChange={setFind} />{can.seeMoney && <CurrencySeg value={showIn} onPick={setShowIn} />}<button className="btn" aria-pressed={!!side} onClick={() => setSide(side ? "" : "open")}><Icon name="file" size={14} />{chase.length ? "Chase papers" : "Papers"}</button></Tabs>
    <div className="split">
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "28%" }}>{w.party}</th><th style={{ width: "24%" }}>{out ? "What for" : "Service"}</th><th className="r" style={{ width: "9%" }}>On hire</th>{can.seeMoney && <><th className="r" style={{ width: "13%" }}>{w.owed}</th><th className="r" style={{ width: "11%" }}>Payment</th></>}<th className="r" style={{ width: "11%" }}>Papers</th></tr></thead>
        <tbody>{list.map((c) => { const p = duePill(c.balance, c.dueOn, today); return <tr key={c.id} className="go-ph"><th className="t"><Link className="row-link" href={`/contractors/${c.id}`}>{c.name}</Link><span className="s">{c.contractNo}</span><span className="ph">{c.service}{c.onHire ? `, ${c.onHire} on hire` : ""}</span>{can.seeMoney && c.papers.tone !== "green" && c.papers.tone !== "grey" && <span className={`ph ${c.papers.tone}`}>Papers: {c.papers.label.charAt(0).toLowerCase() + c.papers.label.slice(1)}</span>}</th><td>{c.service}</td><td className="r">{c.onHire}</td>{can.seeMoney && <><td className="r v1"><b>{show(c.balance, c.currency, showIn, rate)}</b></td><td className="r v2"><Pill tone={p.tone}>{p.label}</Pill></td></>}<td className={`r${can.seeMoney ? "" : " v1"}`}><Pill tone={c.papers.tone}>{c.papers.label}</Pill></td></tr>; })}</tbody></table></div>
        : <Empty icon="building" title={find ? `Nothing matches "${find}"` : rows.length ? "Nobody here" : `No ${w.parties.toLowerCase()} yet`}>{!rows.length && can.money && <>{out ? "Add the companies you work for." : "Add the companies you hire from and pay."}<div><PopLink m="add-contractor" className="btn primary">Add {party}</PopLink></div></>}</Empty>}</div>
      {side && <Panel name="Papers to chase" onClose={() => setSide("")}>
        <section><Head title="Papers to chase" />
          {chase.map((p, n) => <div key={p.id} style={n ? { padding: "10px 0", borderTop: "1px solid var(--line)" } : { padding: "6px 0 10px" }}><div className="between" style={{ alignItems: "center" }}><b><Link href={`/files/${p.id}`} className="quiet">{p.name}</Link></b><Pill tone={p.tone}>{p.label}</Pill></div><div className="s">{p.who}{p.expiresOn ? `, ${p.state === "expired" ? "expired" : "expires"} ${dMonth(p.expiresOn)}` : ""}{p.asked ? ", asked" : ""}</div></div>)}
          {!chase.length && <p className="m">Every certificate is valid for the next 30 days.</p>}
          {chase.length > 0 && send && <button className={`btn${ask.length ? " primary" : ""}`} disabled={busy} onClick={async () => { setBusy(true); await act("file.ask", { ids: (ask.length ? ask : chase).map((p) => p.id) }, { done: `${plural((ask.length ? ask : chase).length, party)} asked` }); setBusy(false); }}>{ask.length ? (ask.length === 1 ? `Ask for the ${ask[0].name.toLowerCase()}` : ask.length === 2 ? "Ask for both" : `Ask for all ${ask.length}`) : "Ask again"}</button>}
        </section>
        {can.seeMoney && <section><Head title={out ? "Who owes you most" : "Share of what you owe"} />
          {owed.map((c) => <div key={c.id} style={{ padding: "5px 0" }}><div className="between" style={{ marginBottom: 4 }}><span>{c.shortName}</span><b>{money(c.worth, to)}</b></div><div className="bar thin"><div style={{ width: `${Math.round((c.worth / owed[0].worth) * 100)}%` }} /></div></div>)}
          {!owed.length && <p className="m">{out ? "Nobody owes you anything." : "You do not owe anyone."}</p>}</section>}
      </Panel>}
    </div>
  </>;
}
