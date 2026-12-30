"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ImportKind } from "@/db/schema";
import { Icon } from "@/components/icons";
import { ImportSteps } from "@/components/import-steps";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Head, I, LinkBtn, Pill } from "@/components/ui";
import { num, plural } from "@/lib/format";
import { KINDS } from "@/lib/import";

type Waiting = { id: number; kind: ImportKind; filename: string; sheet: string; columns: number; rows: number };
export function ChooseFile({ open, first, waiting }: { open: ImportKind[]; first: ImportKind; waiting: Waiting[] }) {
  const { act, online } = useLive();
  const router = useRouter();
  const [kind, setKind] = useState(first);
  const [busy, setBusy] = useState(false), [over, setOver] = useState(false), [error, setError] = useState("");
  const [last, setLast] = useState<{ id: number; file: File; sheets: string[] } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const list = waiting.filter((w) => w.kind === kind);

  const send = async (file: File, more?: { sheet: string; instead: number }) => {
    setBusy(true); setError("");
    const form = new FormData();
    form.set("file", file); form.set("kind", kind);
    if (more) { form.set("sheet", more.sheet); form.set("instead", String(more.instead)); }
    try {
      const r = await fetch("/api/import", { method: "POST", body: form }), body = await r.json().catch(() => ({ error: "Something went wrong on our side" }));
      if (!r.ok) setError(body.error); else { setLast({ id: body.id, file, sheets: body.sheets }); router.refresh(); }
    } catch { setError("Importing needs a connection. Try again when you are back online."); }
    setBusy(false);
  };
  return <>
    <Top title="Import from Excel"><LinkBtn href={KINDS[kind].home}>Cancel</LinkBtn></Top>
    <ImportSteps at={1} />
    <section className="sec-table">
      <Head title="What is in the file?" />
      <div role="radiogroup" aria-label="What is in the file?" className="kind-row">{(Object.keys(KINDS) as ImportKind[]).map((k) => (
        <label key={k} className="choice" style={open.includes(k) ? undefined : { opacity: .55, cursor: "default" }}><input type="radio" name="kind" checked={kind === k} disabled={!open.includes(k)} onChange={() => { setKind(k); setError(""); }} /><span><b className="b" style={{ display: "block" }}>{KINDS[k].title}</b><span className="m" style={{ display: "block" }}>{open.includes(k) ? KINDS[k].about : "Your role cannot import these"}</span></span></label>))}</div>
    </section>
    <section className="sec-table">
      <div className={`drop${over ? " over" : ""}`} style={{ minHeight: 240 }} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) void send(f); }}>
        <I name="upload" tone="blue" size={20} /><div className="b" style={{ fontSize: 13 }}>{busy ? "Reading your file" : <><span className="wide-only">Drop your Excel or CSV file here</span><span className="ph">Pick your Excel or CSV file</span></>}</div><p className="m">One sheet at a time, up to 5,000 rows</p>
        <button className="btn" disabled={busy || !online} onClick={() => pick.current?.click()}>Choose files</button>
        <input ref={pick} type="file" accept=".xlsx,.xls,.csv" hidden aria-label="Excel or CSV file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void send(f); }} />
        {error && <p className="error" role="alert">{error}</p>}
      </div>
      {list.map((w, n) => { const sheets = last?.id === w.id ? last.sheets : []; return (
        <div key={w.id} className="picked" style={n ? { marginTop: 8 } : undefined}><I name="sheet" tone="green" size={16} /><div style={{ flex: "1 1 240px" }}><div className="b5">{w.filename}</div><div className="s">{w.sheet === "CSV" ? "" : `Sheet: ${w.sheet}, `}{plural(w.rows, "row")}, {plural(w.columns, "column")}</div></div>
          {sheets.length > 1 && <select className="input low" style={{ width: 160 }} aria-label="Sheet to read" value={w.sheet} disabled={busy} onChange={(e) => void send(last!.file, { sheet: e.target.value, instead: w.id })}>{sheets.map((x) => <option key={x}>{x}</option>)}</select>}
          {(n > 0 || last?.id === w.id) && <button className="btn square" aria-label={`Remove ${w.filename}`} onClick={() => void act("import.drop", { id: w.id }, { done: `${w.filename} removed` }).then(() => router.refresh())}><Icon name="close" size={13} /></button>}
          <Pill tone="green">Ready</Pill><LinkBtn href={`/import/${w.id}/match`} className="primary">Match columns</LinkBtn></div>); })}
    </section>
    <section className="sec-row"><p className="m">No file yet? Start from a template with the right columns.</p>{open.map((k) => <a key={k} className="btn" href={`/api/templates/${k}`}>{KINDS[k].title} template</a>)}</section>
    <span className="sr" aria-live="polite">{num(list.length)} ready</span>
  </>;
}
