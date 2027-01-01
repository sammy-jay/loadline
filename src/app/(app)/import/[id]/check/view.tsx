"use client";
import { APP_NAME } from "@/lib/app";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ImportKind } from "@/db/schema";
import { ImportSteps } from "@/components/import-steps";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, I, LinkBtn, Pill, Seg, useChoice } from "@/components/ui";
import { num, plural } from "@/lib/format";
import { NEW_PLACE, type Problem } from "@/lib/import";

type Row = { row: number; item: string; state: "ready" | "fix" | "exists"; problem: Problem | null; detail: string; update: boolean };
type Tab = "fix" | "exists" | "ready";
const STEP: Record<Tab, number> = { fix: 6, exists: 50, ready: 50 };
export function Check({ im, rows, names, addPlace }: { im: { id: number; kind: ImportKind; onExisting: string; total: number; again: boolean }; rows: Row[]; names: { site: string[]; contractor: string[] }; addPlace: boolean }) {
  const { act } = useLive();
  const router = useRouter();
  const by = (k: Tab) => rows.filter((r) => r.state === k);
  const [tab, setTab] = useChoice<Tab>("rows", "fix");
  const [shown, setShown] = useState(STEP), [typed, setTyped] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const fix = by("fix"), exists = by("exists"), ready = by("ready"), list = by(tab), some = list.slice(0, shown[tab]), rest = list.length - some.length;
  const go = ready.length + exists.filter((r) => r.update).length, hints = fix.filter((r) => r.problem!.suggest !== null);

  const save = async (fixes: { row: number; field: string; value: string }[], done: string) => {
    setBusy(true); setError("");
    const out = await act("import.fix", { id: im.id, fixes }, { done });
    setBusy(false);
    if (!out.ok) setError(out.error); else router.refresh();
  };
  const apply = (r: Row, value: string) => { if (value.trim() || r.problem!.kind === "text") void save([{ row: r.row, field: r.problem!.field, value: value.trim() }], `Row ${r.row} changed`); };
  const run = async () => {
    setBusy(true); setError("");
    const out = await act("import.apply", { id: im.id }, { quiet: true });
    if (out.ok) router.push(`/import/${im.id}/done`); else { setError(out.error); setBusy(false); }
  };
  const Fix = ({ r }: { r: Row }) => {
    const p = r.problem!, key = `${r.row}:${p.field}:${p.problem}`, value = typed[key] ?? p.start, label = `${p.short} for row ${r.row}`;
    const options = p.kind === "site" ? names.site : p.kind === "contractor" ? names.contractor : p.kind === "currency" ? ["USD", "NGN"] : null;
    if (options) return <select className="input low" aria-label={label} value={value} disabled={busy} onChange={(e) => { setTyped({ ...typed, [key]: e.target.value }); apply(r, e.target.value); }}>{!value && <option value="">Pick one</option>}{options.map((o) => <option key={o}>{o}</option>)}{p.kind === "site" && addPlace && p.shown !== "Blank" && <option value={NEW_PLACE}>Add new location</option>}</select>;
    return <input type="text" className="input low" aria-label={label} value={value} disabled={busy} placeholder={p.kind === "date" ? "28/11/2026" : undefined} onChange={(e) => setTyped({ ...typed, [key]: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") apply(r, value); }} onBlur={() => { if (typed[key] !== undefined && typed[key] !== p.start) apply(r, value); }} />;
  };
  return <>
    <Top title="Check before you import" sub={im.again ? `${plural(rows.length, "row")} left from the last import` : undefined}><LinkBtn href={im.again ? `/import/${im.id}/done` : `/import/${im.id}/match`}>Back</LinkBtn><button className="btn primary" disabled={busy || !go} onClick={run}>{go ? `Import ${num(go)} ready ${go === 1 ? "row" : "rows"}` : "No rows are ready"}</button></Top>
    <ImportSteps at={3} />
    {error && <section className="strip" role="alert" style={{ borderColor: "#f3cdc8", background: "#fdeeec" }}><p className="error">{error}</p></section>}
    <section className="sec-row"><div className="figs">{([["Rows in the file", im.total, ""], ["Ready", ready.length, "green"], ["Need a fix", fix.length, "yellow"], [`Already in ${APP_NAME}`, exists.length, "blue"]] as const).map(([label, n, tone]) => <div key={label}><div className="s">{label}</div><div className={`fig ${tone}`}>{num(n)}</div></div>)}</div><span className="grow" />
      {hints.length > 0 && <button className="btn" disabled={busy} onClick={() => save(hints.map((r) => ({ row: r.row, field: r.problem!.field, value: r.problem!.suggest! })), `${plural(hints.length, "suggestion")} applied`)}>Apply all suggestions</button>}</section>
    <section className="sec-table" style={{ display: "grid", gap: 8, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}><div className="h"><h2>Rows to look at</h2></div><span className="grow" /><div className="slide"><Seg label="Rows to look at" value={tab} onPick={setTab} items={[["fix", `Need a fix, ${num(fix.length)}`], ["exists", `Already here, ${num(exists.length)}`], ["ready", `Ready, ${num(ready.length)}`]]} /></div></div>
      {!list.length ? <Empty title={tab === "fix" ? "Nothing needs a fix" : tab === "exists" ? `Nothing in the file is in ${APP_NAME} yet` : "No rows are ready yet"}>{tab === "fix" && go > 0 ? "You can import every row now." : null}</Empty>
        : <div className="scroll"><table className="tbl end rows" style={{ "--h": "56px" } as never}>{tab === "fix" ? <>
          <thead><tr><th style={{ width: "7%" }}>Row</th><th style={{ width: "22%" }}>Item</th><th style={{ width: "29%" }}>Problem</th><th style={{ width: "14%" }}>In your file</th><th style={{ width: "18%" }}>Fix</th><th className="r" style={{ width: "10%" }}><span className="sr">Status</span></th></tr></thead>
          <tbody>{some.map((r) => <tr key={r.row}><th>{r.row}</th><td className="t"><b>{r.item}</b><span className="ph">Row {r.row}. {r.problem!.problem}</span><span className="ph">In your file: {r.problem!.shown}</span></td><td>{r.problem!.problem}</td><td>{r.problem!.shown}</td><td className="ln">{Fix({ r })}</td><td className="r v1">{r.problem!.suggest !== null ? <button className="pill blue" title="Use this" disabled={busy} onClick={() => apply(r, r.problem!.suggest!)}>Suggested</button> : <Pill tone="yellow">Needs you</Pill>}</td></tr>)}</tbody>
        </> : <>
          <thead><tr><th style={{ width: "7%" }}>Row</th><th style={{ width: "33%" }}>Item</th><th style={{ width: "45%" }}>Details</th><th className="r" style={{ width: "15%" }}>What happens</th></tr></thead>
          <tbody>{some.map((r) => <tr key={r.row}><th>{r.row}</th><td className="t"><b>{r.item}</b><span className="ph">Row {r.row}. {r.detail}</span></td><td className="m">{r.detail}</td><td className={`r ${im.onExisting === "ask" && r.state !== "ready" ? "ln" : "v1"}`}>{r.state === "ready" ? <Pill tone="green">Added</Pill> : im.onExisting === "ask" ? <select className="input low" aria-label={`Row ${r.row}`} value={r.update ? "update" : "skip"} disabled={busy} onChange={(e) => save([{ row: r.row, field: "_existing", value: e.target.value }], `Row ${r.row} changed`)}><option value="update">Update it</option><option value="skip">Skip the row</option></select> : <Pill tone={r.update ? "blue" : "grey"}>{r.update ? "Updated" : "Skipped"}</Pill>}</td></tr>)}</tbody>
        </>}</table></div>}
    </section>
    {(fix.length > 0 || rest > 0) && <section className="strip" style={fix.length ? undefined : { borderColor: "#d8e2ea", background: "#f1f5f8" }}>{fix.length > 0 && <I name="alert" tone="dark-yellow" />}<p>{fix.length > 0 && <><b>Fix or skip the rows that need you.</b> Unfixed rows stay out. You can bring them in later.</>}</p>
      {rest > 0 && <button className="btn" onClick={() => setShown({ ...shown, [tab]: shown[tab] + Math.max(50, STEP[tab]) })}>Show {num(Math.min(rest, 50))} more</button>}
      {fix.length > 0 && <a className="btn" href={`/api/import/${im.id}/rows`}>Download problem rows</a>}</section>}
  </>;
}
