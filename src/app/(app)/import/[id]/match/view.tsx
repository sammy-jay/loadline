"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ImportKind } from "@/db/schema";
import { ImportSteps } from "@/components/import-steps";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { LinkBtn, Pick, Pill } from "@/components/ui";
import { FIELDS } from "@/lib/import";

type Im = { id: number; kind: ImportKind; filename: string; sheet: string; columns: string[]; mapping: string[]; dateOrder: "dmy" | "mdy" | "ymd"; onExisting: "update" | "skip" | "ask" };
export function Match({ im, examples, plain }: { im: Im; examples: string[][]; plain: boolean[] }) {
  const { act } = useLive();
  const router = useRouter();
  const [map, setMap] = useState(im.mapping), [dateOrder, setOrder] = useState(im.dateOrder), [onExisting, setExisting] = useState(im.onExisting), [remember, setRemember] = useState(true);
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const fields = FIELDS[im.kind], field = (k: string) => fields.find((f) => f.key === k);
  const found = im.mapping.filter(Boolean).length;
  const next = async () => {
    setBusy(true); setError("");
    const out = await act("import.match", { id: im.id, mapping: map, dateOrder, onExisting, remember }, { quiet: true });
    if (out.ok) router.push(`/import/${im.id}/check`); else { setError(out.error); setBusy(false); }
  };
  return <>
    <Top title="Match your columns" sub={`${im.filename}${im.sheet === "CSV" ? "" : `, sheet ${im.sheet}`}. We matched ${found} of ${im.columns.length} by their names.`}><LinkBtn href={`/import?kind=${im.kind}`}>Back</LinkBtn><button className="btn primary" disabled={busy} onClick={next}>Check rows</button></Top>
    <ImportSteps at={2} />
    {error && <section className="strip" role="alert" style={{ borderColor: "#f3cdc8", background: "#fdeeec" }}><p className="error">{error}</p></section>}
    <section className="sec-table"><div className="scroll"><table className="tbl end rows" style={{ "--h": "56px" } as never}>
      <thead><tr><th style={{ width: "21%" }}>Your column</th><th style={{ width: "35%" }}>First rows in your file</th><th style={{ width: "28%" }}>Goes into</th><th className="r" style={{ width: "16%" }}>Match</th></tr></thead>
      <tbody>{im.columns.map((c, n) => { const f = field(map[n]), twice = map[n] && map.indexOf(map[n]) !== n; return (
        <tr key={n}><th className="t"><b>{c}</b><span className="ph">{examples[n].slice(0, f?.kind === "date" ? 2 : 3).join(", ")}</span></th><td className="m">{examples[n].slice(0, f?.kind === "date" ? 2 : 3).join(", ")}</td>
          <td className="ln" data-l="Goes into"><select className="input low" aria-label={`Goes into, for ${c}`} value={map[n]} onChange={(e) => setMap(map.map((m, i) => (i === n ? e.target.value : m)))}>{fields.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}<option value="">Do not import</option></select></td>
          <td className="r v1">{!f ? <Pill>Left out</Pill> : twice ? <Pill tone="red">Used twice</Pill> : f.kind === "date" && !plain[n] ? <Pill tone="yellow">Check the format</Pill> : <Pill tone="green">Matched</Pill>}</td></tr>); })}</tbody>
    </table></div></section>
    <section className="sec-table"><div style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "flex-end" }}>
      <div style={{ flex: "1 1 260px" }}><Pick label="Dates are written as" value={dateOrder} onChange={(e) => setOrder(e.target.value as Im["dateOrder"])} options={[["dmy", "Day, month, year"], ["mdy", "Month, day, year"], ["ymd", "Year, month, day"]]} /></div>
      <div style={{ flex: "1 1 260px" }}><Pick label={`If a ${im.kind === "contractors" ? "contract" : "serial"} number already exists`} value={onExisting} onChange={(e) => setExisting(e.target.value as Im["onExisting"])} options={[["update", "Update the existing record"], ["skip", "Skip the row"], ["ask", "Ask me each time"]]} /></div>
      <div style={{ flex: "1 1 260px", minHeight: 30, display: "flex", alignItems: "center" }}><label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />Remember this match for next time</label></div>
    </div></section>
  </>;
}
