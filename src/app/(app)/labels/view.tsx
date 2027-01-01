"use client";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Icon } from "@/components/icons";
import { Top } from "@/components/top";
import { Empty, Find, matches } from "@/components/ui";
import { plural } from "@/lib/format";

/** A sheet of stickers. A phone camera that looks at one opens the item, ready to issue, count or move it. */
export function Labels({ rows, gear }: ViewData<"labels">) {
  const [find, setFind] = useState(""), [off, setOff] = useState<Set<number>>(new Set());
  const list = rows.filter((r) => matches(find, r.name, r.code, r.place)), print = list.filter((r) => !off.has(r.id));
  const turn = (id: number) => setOff((x) => { const n = new Set(x); if (!n.delete(id)) n.add(id); return n; });
  return <>
    <Top title="QR labels" crumb={gear ? ["Equipment", "/equipment"] : ["Inventory", "/inventory"]}><button className="btn primary" disabled={!print.length} onClick={() => window.print()}><Icon name="file" size={14} />Print {plural(print.length, "label")}</button></Top>
    <section className="sec-row no-print"><p className="m grow">Point a phone camera at a label to open the item. Untick the ones you do not need.</p><Find label="Name, code or place" value={find} onChange={setFind} /></section>
    {list.length ? <div className="labels">{list.map((r) => (
      <label key={r.id} className={off.has(r.id) ? "label-card off" : "label-card"}>
        <input type="checkbox" className="no-print" checked={!off.has(r.id)} onChange={() => turn(r.id)} aria-label={`Print ${r.name}`} />
        <svg viewBox={`-4 -4 ${r.size + 8} ${r.size + 8}`} role="img" aria-label={`QR code of ${r.code}`} shapeRendering="crispEdges"><rect x="-4" y="-4" width={r.size + 8} height={r.size + 8} fill="#fff" /><path d={r.d} fill="#000" /></svg>
        <span className="min0"><b>{r.name}</b><span>{r.code}</span><span className="s">{[r.serial, r.place].filter(Boolean).join(", ")}</span></span>
      </label>))}</div> : <Empty icon="box" title={find ? `Nothing matches "${find}"` : "Nothing to label yet"} />}
  </>;
}
