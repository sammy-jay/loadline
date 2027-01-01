"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ImportKind } from "@/db/schema";
import { Icon } from "@/components/icons";
import { ImportSteps } from "@/components/import-steps";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Head, I, LinkBtn } from "@/components/ui";
import { when } from "@/lib/dates";
import { num, plural } from "@/lib/format";
import { KINDS } from "@/lib/import";

type Im = { id: number; kind: ImportKind; filename: string; by: string; at: string; undone: boolean; added: number; updated: number; left: number; places: { name: string; added: number; updated: number; low: number }[] };
export function Done({ im }: { im: Im }) {
  const { refs: { today }, act } = useLive();
  const router = useRouter();
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const k = KINDS[im.kind], all = im.added + im.updated, stock = im.kind === "inventory";
  const sum = (x: "added" | "updated" | "low") => im.places.reduce((n, p) => n + p[x], 0);
  const at = when(im.at, today).replace("Today, ", "today at ").replace(/^(\w{3} \d+ \w+), /, "on $1 at ");
  const undo = async () => {
    setBusy(true); setError("");
    const out = await act("import.undo", { id: im.id }, { done: "The import was undone" });
    if (out.ok) router.push(k.home); else { setError(out.error); setBusy(false); }
  };
  const said = [im.added && `${num(im.added)} added`, im.updated && `${num(im.updated)} updated`].filter(Boolean).join(" and ");
  return <>
    <Top title={im.undone ? "Import undone" : "Import finished"} sub={`${im.filename}, by ${im.by}, ${at}`}><LinkBtn href={`/import?kind=${im.kind}`}>Import another file</LinkBtn></Top>
    <ImportSteps at={5} />
    {im.undone ? <section className="strip grey" style={{ padding: "16px 28px" }}><p><b>This import was undone.</b> The {k.many} are as they were before it.</p><LinkBtn href={k.home}>Open {k.title.toLowerCase()}</LinkBtn></section> : <>
      <section className="strip green" style={{ padding: "16px 28px", gap: 14 }}><span className="big-tick"><Icon name="check" size={18} /></span><div style={{ flex: "1 1 320px", color: "var(--ink)" }}><div className="b" style={{ fontSize: 14, lineHeight: 1.15 }}>{num(all)} {all === 1 ? `${k.one} is` : `${k.many} are`} in {APP_NAME}</div><div>{said}. You can search all of them now.</div></div><LinkBtn href={k.home}>Open {k.title.toLowerCase()}</LinkBtn></section>
      <div className="split"><div className="main">
        {im.left > 0 && <section className="strip"><I name="alert" tone="dark-yellow" /><p><b>{plural(im.left, "row")} {im.left === 1 ? "was" : "were"} left out.</b> {im.left === 1 ? "It still needs" : "They still need"} a fix.</p><LinkBtn href={`/import/${im.id}/check`}>Fix {im.left === 1 ? "it" : "them"} now</LinkBtn><a className="btn" href={`/api/import/${im.id}/rows`}>Download rows</a></section>}
        <section className="sec-table"><Head title="What was brought in" /><div className="scroll"><table className="tbl end fits rows" style={{ "--h": "56px" } as never}>
          <thead><tr><th style={{ width: "40%" }}>{im.kind === "rentals" ? "Contractor" : im.kind === "inventory" ? "Location" : "Records"}</th><th className="r" style={{ width: "20%" }}>Added</th><th className="r" style={{ width: "20%" }}>Updated</th>{stock && <th className="r" style={{ width: "20%" }}>Below minimum</th>}</tr></thead>
          <tbody>{im.places.map((p) => <tr key={p.name}><th className="t"><b>{p.name}</b>{stock && p.low > 0 && <span className="ph red">{num(p.low)} below minimum</span>}</th><td className="r v1">{num(p.added)}<span className="pi m"> added</span></td><td className="r v2">{num(p.updated)}<span className="pi m"> updated</span></td>{stock && <td className="r"><span className={p.low ? "red" : undefined}>{num(p.low)}</span></td>}</tr>)}
            <tr><th className="t"><b>Total</b></th><td className="r v1"><b>{num(sum("added"))}</b><span className="pi m"> added</span></td><td className="r v2"><b>{num(sum("updated"))}</b><span className="pi m"> updated</span></td>{stock && <td className="r"><b>{num(sum("low"))}</b></td>}</tr></tbody>
        </table></div></section>
      </div>
        <aside className="aside wide-pad" style={{ "--w": "300px" } as never}><section><Head title="Something wrong?" />
          <p style={{ margin: "8px 0 14px" }}>Undo takes out the {num(im.added)} new {im.added === 1 ? "record" : "records"}{im.updated > 0 && ` and puts the ${num(im.updated)} updated ${im.updated === 1 ? "one" : "ones"} back as they were`}.</p>
          {sure ? <div style={{ display: "flex", gap: 8 }}><button className="btn danger" disabled={busy} onClick={undo}>Yes, undo it</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></div> : <button className="btn" onClick={() => setSure(true)}>Undo this import</button>}
          {error && <p className="error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
          <p style={{ margin: "14px 0 0" }}><Link href={`/activity?q=${encodeURIComponent(im.filename)}`}>See it in the activity log</Link></p></section></aside>
      </div></>}
  </>;
}
