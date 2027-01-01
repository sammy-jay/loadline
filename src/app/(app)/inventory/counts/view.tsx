"use client";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { useUnsaved } from "@/components/draft";
import { Top } from "@/components/top";
import { Empty, Find, matches, Pill, PopLink, useChoice, type Tone } from "@/components/ui";
import { dMonthYear, local } from "@/lib/dates";
import { num, parseNumber, plural } from "@/lib/format";

type Row = ViewData<"counts">["rows"][number];
const STATE: Record<Row["status"], [Tone, string]> = { open: ["yellow", "Counting"], sent: ["blue", "To approve"], approved: ["green", "Approved"] };
/** A count of a whole site. It changes nothing until a second person has looked at the differences. */
export function Counts({ rows }: ViewData<"counts">) {
  const { can } = useLive().refs, [picked, pick] = useChoice<string>("id", ""), sel = rows.find((r) => String(r.id) === picked);
  if (sel) return <One key={`${sel.id}:${sel.status}`} n={sel} back={() => pick("")} />;
  return <>
    <Top title="Stock counts" crumb={["Inventory", "/inventory"]}>{can.inventory && <PopLink m="start-count" className="btn primary"><Icon name="plus" size={14} />Count a site</PopLink>}</Top>
    {rows.length ? <div className="scroll"><table className="tbl wide two-line rows"><thead><tr><th style={{ width: "34%" }}>Site</th><th style={{ width: "24%" }}>By</th><th style={{ width: "24%" }}>Counted</th><th className="r" style={{ width: "18%" }}>Status</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.id} className="go" onClick={() => pick(String(r.id))}><th className="t"><button className="row-btn" onClick={() => pick(String(r.id))}>{r.site}</button><span className="s">{dMonthYear(local(r.at).date)}</span></th><td>{r.by}</td><td>{r.rows.filter((x) => x.counted !== null).length} of {r.rows.length}</td><td className="r v1"><Pill tone={STATE[r.status][0]}>{STATE[r.status][1]}</Pill></td></tr>)}</tbody></table></div>
      : <Empty icon="box" title="No counts yet">Count everything at a site on your phone. Someone else approves the differences.{can.inventory && <div><PopLink m="start-count" className="btn primary">Count a site</PopLink></div>}</Empty>}
  </>;
}
function One({ n, back }: { n: Row; back(): void }) {
  const { refs: { can, user }, act } = useLive(), [f, set] = useState<Record<number, string>>({}), [find, setFind] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), open = n.status === "open", edit = open && can.inventory;
  useUnsaved(Object.keys(f).length > 0);
  const text = (r: Row["rows"][number]) => f[r.stockId] ?? (r.counted === null ? "" : String(r.counted)), val = (r: Row["rows"][number]) => { const t = text(r).trim(); return t ? parseNumber(t) : null; };
  const list = n.rows.filter((r) => matches(find, r.name, r.code)), done = n.rows.filter((r) => val(r) !== null).length, off = n.rows.filter((r) => r.counted !== null && r.counted !== r.had);
  const go = async (action: string, payload: object, say: string, leave = false) => { setBusy(true); setError(""); const out = await act(action, payload, { done: say }); setBusy(false); if (!out.ok) setError(out.error); else { set({}); if (leave) back(); } };
  const save = (send: boolean) => { const bad = n.rows.find((r) => text(r).trim() && val(r) === null); if (bad) return setError(`The count of ${bad.name} must be a number`); return void go("count.save", { id: n.id, send, rows: n.rows.filter((r) => f[r.stockId] !== undefined).map((r) => ({ stockId: r.stockId, counted: val(r) })) }, send ? "Handed in for approval" : "Saved so far"); };
  return <>
    <Top title={`Count of ${n.site}`} crumb={["Stock counts", "/inventory/counts"]} sub={`${n.by}, ${dMonthYear(local(n.at).date)}`}>
      {edit && <><button className="btn" disabled={busy || !Object.keys(f).length} onClick={() => save(false)}>Save</button><button className="btn primary" disabled={busy || !done} onClick={() => save(true)}>Hand in</button></>}
      {n.status === "sent" && can.stockFull && <><button className="btn" disabled={busy} onClick={() => void go("count.approve", { id: n.id, back: true }, "Sent back")}>Send back</button><button className="btn primary" disabled={busy || n.byId === user.id} title={n.byId === user.id ? "Someone else has to approve your own count" : undefined} onClick={() => void go("count.approve", { id: n.id }, "Count approved")}>Approve</button></>}
    </Top>
    <section className="tabs"><Pill tone={STATE[n.status][0]}>{STATE[n.status][1]}</Pill><span className="m">{open ? `${done} of ${n.rows.length} counted` : `${plural(off.length, "difference")}${n.approvedBy ? `, approved by ${n.approvedBy}` : ""}`}</span><span className="error" role="alert">{error}</span><span className="grow" /><div className="tab-tools"><Find label="Material" value={find} onChange={setFind} />{edit && <button className="btn" disabled={busy} onClick={() => void go("count.drop", { id: n.id }, "Count stopped", true)}>Stop this count</button>}</div></section>
    {n.status === "sent" && n.byId === user.id && <p className="note" style={{ margin: "14px 28px 0" }}>Someone else has to approve your own count.</p>}
    <div className="scroll"><table className="tbl wide two-line rows fits"><thead><tr><th style={{ width: "46%" }}>Material</th><th className="r" style={{ width: "18%" }}>{open ? "" : "Records said"}</th><th className="r" style={{ width: "20%" }}>Counted</th><th className="r" style={{ width: "16%" }}>{open ? "" : "Difference"}</th></tr></thead>
      <tbody>{(open ? list : [...list].sort((a, b) => Number(b.counted !== null && b.counted !== b.had) - Number(a.counted !== null && a.counted !== a.had))).map((r) => { const diff = r.counted === null ? null : r.counted - r.had; return <tr key={r.stockId}><th className="t"><b>{r.name}</b><span className="s">{r.code}</span>{!open && <span className="ph">Records said {num(r.had)} {r.unit}</span>}</th><td className="r m">{open ? r.unit : `${num(r.had)} ${r.unit}`}</td>
        <td className="r v1">{edit ? <input className="input r low" style={{ width: 110 }} inputMode="decimal" aria-label={`Counted, ${r.name}`} value={text(r)} onChange={(e) => set({ ...f, [r.stockId]: e.target.value })} /> : r.counted === null ? <span className="m">Not counted</span> : <b>{num(r.counted)}</b>}</td><td className="r v2">{!open && diff !== null && (diff ? <Pill tone={diff < 0 ? "red" : "yellow"}>{diff > 0 ? "+" : ""}{num(diff)}</Pill> : <Pill tone="green">Same</Pill>)}</td></tr>; })}</tbody></table></div>
    {edit && <p className="m" style={{ padding: "16px 28px" }}>The records are not shown while you count, so the count is your own.</p>}
  </>;
}
