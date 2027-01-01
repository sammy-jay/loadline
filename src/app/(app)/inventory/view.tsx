"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Panel } from "@/components/panel";
import { Top } from "@/components/top";
import { Empty, Find, Head, I, Kpi, KV, LinkBtn, Log, Mark, matches, Pick, PickRow, Pill, PopLink, Seg, Tabs, useChoice } from "@/components/ui";
import type { Waiting } from "@/lib/offline";
import type { SearchIn } from "@/lib/search";
import { stockBar, stockState } from "@/lib/calc";
import { dayOrToday, daysBetween, dm, local, wdm, weekday, when } from "@/lib/dates";
import { num, plural, signed } from "@/lib/format";

type Coming = { id: number; quantity: number; unit: string; waybill: string | null; supplier: string | null; dueOn: string; arrived: boolean };
type Row = {
  id: number; name: string; code: string; serial: string; siteId: number; unit: string; onHand: number; minimum: number; atRepair: number; countedOn: string | null;
  vessel: { backloadId: number; number: string; quantity: number; dueAt: string | null }[]; coming: Coming[]; waybills: string[]; past: { on: string; text: string }[];
};
type Move = { id: number; at: string; title: string; movement: string; reference: string | null; quantity: number; by: string };

/** Changes still waiting on this computer already show in the figures. */
function withWaiting(rows: Row[], waiting: Waiting[]) {
  const out = rows.map((r) => ({ ...r }));
  for (const w of waiting) {
    if (w.state !== "waiting") continue;
    const p = w.payload as { id?: number; count?: number; quantity?: number; toSiteId?: number; name?: string; siteId?: number };
    const row = out.find((r) => r.id === p.id), q = p.quantity ?? 0;
    if (w.action === "stock.count" && row) row.onHand = p.count ?? row.onHand;
    if (w.action === "stock.issue" && row) { row.onHand -= q; const to = out.find((r) => r.siteId === p.toSiteId && r.name === row.name); if (to) to.onHand += q; }
    if (w.action === "stock.repaired" && row) { row.onHand += q; row.atRepair -= q; }
    if (w.action === "stock.add") { const to = out.find((r) => r.siteId === p.siteId && r.name.toLowerCase() === p.name?.trim().toLowerCase()); if (to) to.onHand += q; }
  }
  return out;
}
function expected(r: Row, today: string) {
  if (r.vessel.length) return `${num(r.vessel.reduce((n, v) => n + v.quantity, 0))} on ${r.vessel[0].number}`;
  const d = r.coming[0];
  if (d) return d.arrived ? `${num(d.quantity)} to be checked in` : d.dueOn === today ? `${num(d.quantity)} today` : `${num(d.quantity)} ${d.dueOn < today ? "was due" : "on"} ${wdm(d.dueOn)}`;
  return r.atRepair ? `${num(r.atRepair)} at repair` : "";
}

export function Inventory({ rows, moves, movedToday, received }: { rows: Row[]; moves: Move[]; movedToday: number; received: { id: number; number: string; items: number; site: string } | null }) {
  const { refs: { today, sites, can }, online, savedAt, waiting } = useLive();
  const [tab, setTab] = useChoice<string>("tab", "all");
  const [site, setSite] = useChoice<string>("site", "");
  const [status, setStatus] = useChoice<string>("status", "");
  const [due, setDue] = useChoice<string>("due", "");
  const [view, setView] = useChoice<"stock" | "moves">("view", "stock");
  const [picked, pick] = useChoice<string>("id", "");
  const [find, setFind] = useState("");
  const [where, setWhere] = useState<SearchIn | "">("");
  const [more, setMore] = useState(false);
  const all = useMemo(() => withWaiting(rows, waiting).map((r) => ({ ...r, state: stockState(r) })), [rows, waiting]);
  const inside: SearchIn = where || (/^(wb|bl)-?/i.test(find) ? "waybill" : "all");
  const bills = (r: Row) => [...r.waybills, ...r.vessel.map((v) => v.number)];
  const list = all.filter((r) => (tab === "all" || (tab === "low" ? r.state.key === "low" : String(r.siteId) === tab)) && (!site || String(r.siteId) === site) && (!status || r.state.key === status) && (!due || r.vessel.length + r.coming.length > 0)
    && (inside === "waybill" ? matches(find, ...bills(r)) : inside === "name" ? matches(find, r.name) : inside === "serial" ? matches(find, r.serial) : matches(find, r.name, r.code, r.serial, ...bills(r))));
  const low = all.filter((r) => r.state.key === "low"), out = all.filter((r) => r.onHand === 0);
  const wanted = all.find((r) => String(r.id) === picked);
  const sel = (wanted && (list.includes(wanted) || !find) ? wanted : null);
  const toggle = (r: Row) => pick(r === sel ? "" : String(r.id));
  const sea = all.flatMap((r) => r.vessel), boats = [...new Set(sea.map((v) => v.number))];
  const filters = [site, status, due].filter(Boolean).length;
  const byBill = !!find && inside === "waybill";
  const places = sites.filter((s) => all.some((r) => r.siteId === s.id));
  return <>
    <Top title="Inventory">
      <LinkBtn href="/inventory/counts"><Icon name="check" size={14} />Stock counts</LinkBtn><LinkBtn href="/labels" className="wide-only">QR labels</LinkBtn>
      {can.inventory && <><LinkBtn href="/import?kind=inventory"><Icon name="sheet" size={14} />Import</LinkBtn><PopLink m="add-stock" className="btn primary"><Icon name="plus" size={14} />Add stock</PopLink></>}
    </Top>
    {!online && <section className="strip" role="status"><I name="offline" tone="dark-yellow" /><p><b>Working offline.</b> {savedAt ? `Saved copy from ${savedAt}. ` : ""}Changes are sent when the connection is back.</p><LinkBtn href="/sync">{waiting.length} waiting</LinkBtn></section>}
    {received && <section className="strip green" role="status"><I name="check" tone="green" /><p><b>{received.number} received.</b> {plural(received.items, "item")} joined {received.site} stock.</p><Link href={`/backload/${received.id}`}>See the backload</Link></section>}
    <section className="kpis">
      <Kpi label="Materials" value={all.length} />
      <Kpi label="Below minimum" value={low.length} bad={low.length > 0} note={out.length ? `${num(out.length)} out of stock` : ""} />
      <Kpi label="On the vessel" value={num(sea.reduce((n, v) => n + v.quantity, 0))} note={boats.length ? `on ${boats.join(", ")}` : ""} />
      <Kpi label="Moved today" value={movedToday} note={movedToday === 1 ? "change" : "changes"} />
    </section>
    <Tabs value={tab} onPick={(k) => { setTab(k); pick(""); }} items={[["all", "All", all.length], ...places.map((s): [string, string, number] => [String(s.id), s.name, all.filter((r) => r.siteId === s.id).length]), ["low", "Low", low.length]]}>
      <Find label="Name, serial, waybill" value={find} onChange={(v) => { setFind(v); if (!v) setWhere(""); }} />
      {find ? <select aria-label="Search in" className="input low" style={{ width: 110 }} value={inside} onChange={(e) => setWhere(e.target.value as SearchIn)}><option value="waybill">Waybill</option><option value="all">Any field</option><option value="name">Name</option><option value="serial">Serial number</option></select>
        : <div className="menu-pop"><button className="btn" aria-expanded={more} onClick={() => setMore(!more)}><Icon name="filter" size={14} />Filter{filters ? `, ${filters}` : ""}</button>
          {more && <div onKeyDown={(e) => e.key === "Escape" && setMore(false)}>
            <Pick label="Status" value={status} onChange={(e) => setStatus(e.target.value)} options={[["", "Any"], ["low", "Low"], ["near", "Near its minimum"], ["ok", "In stock"], ["out", "Out"], ["repair", "At repair"]]} />
            <Pick label="Location" value={site} onChange={(e) => setSite(e.target.value)} options={[["", "Any"], ...sites.map((s): [string, string] => [String(s.id), s.name])]} />
            <label className="check"><input type="checkbox" checked={!!due} onChange={(e) => setDue(e.target.checked ? "1" : "")} />Only with stock on its way</label>
            <div className="between"><button className="link" disabled={!filters} onClick={() => { setStatus(""); setSite(""); setDue(""); }}>Clear</button><button className="btn" onClick={() => setMore(false)}>Done</button></div>
          </div>}</div>}
      <Seg label="Show" value={view} onPick={(v) => { setView(v); pick(""); }} items={[["stock", "Stock"], ["moves", "Movements"]]} />
    </Tabs>
    <div className="split">
      <div className="main">
        {view === "moves" ? <Moves rows={moves.filter((m) => matches(find, m.title, m.movement, m.reference, m.by))} today={today} /> : list.length ? <div className="scroll"><table className="tbl wide two-line rows">
          <thead><tr>{([["Material", 30], ["Location", 14], ["On hand", 10, 1], ["Against minimum", 18], [byBill ? "Waybill" : "Expected", 17], ["Status", 11, 1]] as [string, number, number?][]).map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>
          <tbody>{list.map((r) => (
            <PickRow key={r.id} on={r === sel} onPick={() => toggle(r)}>
              <th className="t"><button className="row-btn" aria-pressed={r === sel} onClick={() => toggle(r)}>{r.name}</button><span className="s wide-only">{[r.code, r.serial].filter(Boolean).join(", ")}</span><span className="ph">{sites.find((s) => s.id === r.siteId)?.name}</span>{(byBill || expected(r, today)) && <span className="ph">{byBill ? bills(r).find((b) => b.toLowerCase().includes(find.trim().toLowerCase())) : expected(r, today)}</span>}</th><td>{sites.find((s) => s.id === r.siteId)?.name}</td>
              <td className="r v1"><b>{num(r.onHand)}</b>{r.minimum > 0 && <span className="pi m"> of {num(r.minimum)}</span>}</td><td>{r.minimum ? <div className="level-row"><div className="level"><div className={r.state.tone === "red" ? "red" : undefined} style={{ width: `${stockBar(r.onHand, r.minimum)}%` }} /><i /></div><span className="s">{num(r.minimum)}</span></div> : <span className="m">No minimum</span>}</td><td>{byBill ? <Mark text={bills(r).find((b) => b.toLowerCase().includes(find.trim().toLowerCase())) ?? ""} find={find.trim()} /> : expected(r, today)}</td><td className="r v2"><Pill tone={r.state.tone}>{r.state.label}</Pill></td>
            </PickRow>))}</tbody></table></div>
          : <Empty icon="box" title={find ? `Nothing matches "${find}"` : all.length ? "Nothing matches these filters" : "No stock yet"}>{find ? "Try another word, or search in any field." : !all.length && can.inventory && <>Add the first material, or bring in the sheet you use today.<div><LinkBtn href="/import?kind=inventory" className="primary">Import from Excel</LinkBtn></div></>}</Empty>}
      </div>
      {sel && view === "stock" && <Panel name={sel.name} onClose={() => pick("")}><Side key={sel.id} r={sel} site={sites.find((s) => s.id === sel.siteId)?.name ?? ""} today={today} edit={can.inventory} /></Panel>}
    </div>
  </>;
}

function Moves({ rows, today }: { rows: Move[]; today: string }) {
  if (!rows.length) return <Empty icon="box" title="No movements to show">Stock that is added, issued, counted or sent back is listed here.</Empty>;
  return <>
    <div className="scroll"><table className="tbl wide two-line rows">
      <thead><tr><th style={{ width: "34%" }}>Material</th><th style={{ width: "26%" }}>Movement</th><th className="r" style={{ width: "12%" }}>Quantity</th><th className="r" style={{ width: "28%" }}>When</th></tr></thead>
      <tbody>{rows.map((m) => <tr key={m.id}><th className="t"><b>{m.title}</b>{m.reference && <span className="s">{m.reference}</span>}<span className="ph">{m.movement}</span></th><td>{m.movement}</td><td className={`r b v1${m.quantity > 0 ? " up" : ""}`}>{signed(m.quantity)}</td><td className="r v2 s">{when(m.at, today)}<span className="s">{m.by}</span></td></tr>)}</tbody></table></div>
    <p className="foot-link"><Link href="/activity?area=Inventory">See everything in the activity log</Link></p>
  </>;
}

function Side({ r, site, today, edit }: { r: Row & { state: ReturnType<typeof stockState> }; site: string; today: string; edit: boolean }) {
  const short = r.minimum - r.onHand, d = r.coming[0], v = r.vessel[0];
  const unit = r.unit === "off" ? "" : ` ${r.unit}`;
  const until = d && !d.arrived && d.dueOn >= today && r.onHand + d.quantity >= r.minimum ? (d.dueOn === today ? " until today's delivery" : daysBetween(today, d.dueOn) < 7 ? ` until ${weekday(d.dueOn)}` : ` until ${dm(d.dueOn)}`) : "";
  return <>
    <section><div className="name-row"><div className="grow"><b>{r.name}</b><div className="s">{r.code}, {site}</div></div><Pill tone={r.state.tone}>{r.state.label}</Pill></div></section>
    <section>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}><span className="big" style={{ letterSpacing: 0 }}>{num(r.onHand)}</span><span className="m">{r.minimum ? `of ${num(r.minimum)} minimum` : "on hand"}</span></div>
      {r.minimum > 0 && <div style={{ margin: "9px 0 5px" }}><div className="bar"><div className={short > 0 ? "red" : undefined} style={{ width: `${Math.min(100, (r.onHand / r.minimum) * 100)}%` }} /></div></div>}
      <div className="s">{short > 0 ? `${num(short)} short${until}` : r.minimum ? short === 0 ? "Exactly at the minimum" : `${num(-short)} above the minimum` : "No minimum is set"}</div>
      {edit && <div className="acts"><PopLink m="add-stock" id={r.id} className="btn primary">Add stock</PopLink><PopLink m="issue" id={r.id} className="btn">Issue stock</PopLink></div>}
    </section>
    {(v || d || r.atRepair > 0) && <section>
      <Head title={v ? "On the vessel" : d?.arrived ? "To be checked in" : d ? "Expected" : "At repair"}>{d?.arrived && !v && edit ? <PopLink m="add-stock" id={r.id} to={String(d.id)}>Check in</PopLink> : !v && !d && edit && <PopLink m="repaired" id={r.id}>Back from repair</PopLink>}</Head>
      {v && <><KV k={v.dueAt ? `Due ${dayOrToday(local(v.dueAt).date, today).toLowerCase()}, ${local(v.dueAt).time}` : "Quantity"}>{num(v.quantity)}{unit}</KV><KV k="Backload"><Link href={`/backload/${v.backloadId}`}>{v.number}</Link></KV><KV k="Stock after">{num(r.onHand + v.quantity)}</KV></>}
      {!v && d && <><KV k={d.arrived ? `Arrived ${wdm(d.dueOn)}` : dayOrToday(d.dueOn, today)}>{num(d.quantity)} {d.unit === "off" ? "" : d.unit}</KV>{d.waybill && <KV k="Waybill">{d.waybill}</KV>}{d.supplier && <KV k="Supplier">{d.supplier}</KV>}<KV k="Stock after">{num(r.onHand + d.quantity)}</KV></>}
      {!v && !d && <KV k="Sent for repair">{num(r.atRepair)}{unit}</KV>}
    </section>}
    {(r.past.length > 0 || r.coming.some((c) => !c.arrived)) && <section>
      <Head title="History" />
      {r.past.slice().reverse().map((h, n) => <Log key={n} when={h.on}>{h.text}</Log>)}
      {r.coming.filter((c) => !c.arrived).map((c) => <Log key={c.id} when={dm(c.dueOn)} hollow>{num(c.quantity)} due at {site}</Log>)}
    </section>}
    <section>
      {r.serial && <KV k={/^[A-Z]{3}-\d{4}$/.test(r.serial) && r.unit === "sacks" ? "Batch" : "Serial or batch"}>{r.serial}</KV>}
      <KV k="Last counted">{r.countedOn ? dayOrToday(r.countedOn, today) : "Not counted yet"}</KV>
      {edit && <div className="links"><PopLink m="count" id={r.id}>Count it</PopLink><PopLink m="edit-stock" id={r.id}>Edit details</PopLink>{r.atRepair > 0 && (v || d) && <PopLink m="repaired" id={r.id}>Back from repair</PopLink>}</div>}
    </section>
  </>;
}
