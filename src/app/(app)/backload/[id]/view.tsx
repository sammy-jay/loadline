"use client";
import Link from "next/link";
import type { ViewData } from "@/data/views";
import { useLive } from "@/components/live";
import { byReason, reasonTone, Step, steps } from "@/components/steps";
import { Top } from "@/components/top";
import { Empty, Head, I, Pill, PopLink } from "@/components/ui";
import { dm, local, wdm } from "@/lib/dates";
import { firstWord, plural, tonnes } from "@/lib/format";

export function Manifest({ b, outcomes, files }: ViewData<"backload">) {
  const { refs: { today, can, user, company }, act } = useLive();
  const packing = b.status === "packing";
  const note = (x: ReturnType<typeof steps>[number]) => {
    if (x.done) return x.by;
    if (x.due) return `Due ${x.due.date === today ? "" : `${dm(x.due.date)}, `}${x.due.time}`;
    if (x.now && packing) return "Now";
    if (x.name === "Sailing") return `Planned ${wdm(b.sailOn)}`;
    return "Not yet";
  };
  const waste = b.lines.filter((l) => l.reason === "Waste" && !l.missing), here = waste.filter((l) => !l.disposal);
  const got = b.receivedAt ? local(b.receivedAt) : null;
  return <>
    <Top title={b.number} crumb={["Backload", "/backload"]} sub={`${b.vessel}, ${b.from.name} to ${b.to.port}`}>
      {can.sign && (b.status === "checked" || b.status === "loaded") && <button className="btn" onClick={() => act("backload.step", { id: b.id, to: "packing", by: user.name }, { done: `${b.number} is open for packing again` })}>Open again</button>}
      <button className="btn" onClick={() => window.print()}>Print</button>
      {can.sign && packing && <><PopLink m="add-unit" id={b.id} className={`btn${b.lines.length ? "" : " primary"}`}>Add a unit</PopLink>{b.lines.length > 0 && <PopLink m="checked" id={b.id} className="btn primary">Mark as checked</PopLink>}</>}
      {can.sign && b.status === "checked" && <PopLink m="loaded" id={b.id} className="btn primary">Mark as loaded</PopLink>}
      {can.sign && b.status === "loaded" && <PopLink m="sail" id={b.id} className="btn primary">Sign and sail</PopLink>}
      {can.sign && b.status === "sailing" && <PopLink m="receive" id={b.id} className="btn primary">Receive at {firstWord(b.to.port)}</PopLink>}
    </Top>
    <div className="print-head"><h1>Backload manifest {b.number}</h1><p>{company.name}. {b.vessel}, {b.from.name} to {b.to.port}. Waybill {b.waybill}.</p></div>
    <section className="steps">{steps(b).map((x) => <div key={x.name}><Step done={x.done} now={x.now} size={20} /><span><b>{x.name}</b><span className="s">{x.name === "Received" && got ? `${x.by}, ${got.date === today ? got.time : dm(got.date)}` : note(x)}</span></span></div>)}</section>
    {b.lines.length ? <>
      <section className="sec deck-sec">
        <Head title="Deck plan"><span className="deck-key">{byReason(b.lines).map((r) => <span key={r.reason}><span className={`dot ${r.tone}`} />{r.reason} {r.text}</span>)}</span></Head>
        <div className="scroll"><div className="deck" style={{ "--min": `${190 + b.lines.length * 82}px` } as never}><div>{b.lines.map((l) => <div key={l.id} className={`unit ${reasonTone(l.reason)}${l.missing ? " gone" : ""}`} style={{ flex: `${(l.kg / 1000).toFixed(1)} 1 60px` }} title={l.contents}><span className="between"><b className="b">{l.line}</b><span className="s">{tonnes(l.kg)}</span></span><span>{l.unitNo}</span></div>)}</div><div className="bridge">Bridge</div></div></div>
      </section>
      <div className="scroll"><table className="tbl wide rows" style={{ "--h": "56px" } as never}>
        <thead><tr>{([["Line", 5], ["Unit", 12], ["Contents", 23], ["Owner", 20], ["Weight", 9, 1], ["Reason", 11], ["What happens to inventory", 20]] as [string, number, number?][]).map(([h, w, r]) => <th key={h} className={r ? "r" : undefined} style={{ width: `${w}%` }}>{b.status === "received" && w === 20 && h !== "Owner" ? "What happened to inventory" : h}</th>)}</tr></thead>
        <tbody>{b.lines.map((l, n) => <tr key={l.id}><th className="m">{l.line}</th><td className="t"><b>{l.unitNo}</b><span className="ph">{l.contents}</span><span className="ph">{l.owner}</span></td><td>{l.contents}</td><td className="m">{l.owner}</td><td className="r v1">{tonnes(l.kg)}</td><td className="v2 s-ph"><span className={`dot ${reasonTone(l.reason)}`} />{l.reason}</td>
          <td className="ln"><span className="between"><span className={l.missing ? "red" : undefined}>{outcomes[n]}</span>{packing && can.sign && <button className="link no-print" onClick={() => act("backload.removeLine", { id: l.id }, { done: `${l.unitNo} taken off` })}>Take off</button>}</span></td></tr>)}
          <tr className="sum"><th /><td className="t">{plural(b.lines.length, "unit")}</td><td /><td /><td className="r v1">{tonnes(b.kg)}</td><td /><td /></tr></tbody></table></div>
      <section className="sec-table pair">
        {waste.length > 0 && <div><Head title="Waste, from site to disposal">{got && here.length > 0 && can.sign && <PopLink m="dispose" id={b.id}>Record disposal</PopLink>}</Head>
          {waste.map((l) => <div key={l.id} className="entry between"><span className="min0 wrap"><b>{l.unitNo}</b>, {l.contents}<span className="s" style={{ display: "block" }}>{l.disposal ? `${l.disposal.by}, ${dm(l.disposal.on)}, paper ${l.disposal.paper}` : tonnes(l.kg)}</span></span><Pill tone={l.disposal ? "green" : got ? "yellow" : "grey"}>{l.disposal ? "Disposed of" : got ? "At the yard" : b.status === "sailing" ? "At sea" : "On site"}</Pill></div>)}</div>}
        <div className="no-print"><Head title="Papers"><PopLink m="upload" to={`backload:${b.id}`}>Add</PopLink></Head>{files.map((f) => <Link key={f.id} href={`/files/${f.id}`} className="file-row"><I name="file" /><span className="grow">{f.name}</span></Link>)}{!files.length && <p className="m">{waste.length ? "Add the waybill and the disposal paper." : "No papers yet."}</p>}</div>
      </section>
      <div className="print-sign"><span>Vessel master</span><span>Received at {b.to.port}</span></div>
    </> : <Empty icon="ship" title="No units on this manifest yet">Add each skip, basket or container as it is packed.{can.sign && <div><PopLink m="add-unit" id={b.id} className="btn primary">Add a unit</PopLink></div>}</Empty>}
  </>;
}
