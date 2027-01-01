"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { Draft, callAi } from "@/components/assist";
import { useRefs } from "@/components/live";
import { Icon } from "@/components/icons";
import { Top } from "@/components/top";
import { Empty, Field } from "@/components/ui";
import { dMonthYear, parseDate } from "@/lib/dates";

const open = (q: string, more: Record<string, string> = {}) => `/ask?${new URLSearchParams({ q, ...Object.fromEntries(Object.entries(more).filter(([, v]) => v)) })}`;
/** Ready-made questions, each answered from the records. With the assistant on, people can also type one in their own words. */
export function AskPage(v: ViewData<"ask">) {
  const { ai } = useRefs(), router = useRouter(), [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const ask = async () => {
    setBusy(true); setError("");
    const r = await callAi<{ q: string; words: string; from: string; to: string }>("ask", { question: text });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(open(r.data.q, { words: r.data.words, from: r.data.from, to: r.data.to }));
  };
  return <>
    <Top title="Ask" sub="Answers from your own records" />
    <div className="main ask">
      {ai && <form className="ask-box" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) void ask(); }}>
        <input className="input" aria-label="Your question" placeholder="What did we spend on cranes in November?" value={text} onChange={(e) => setText(e.target.value)} maxLength={300} />
        <button className="btn primary" disabled={busy || !text.trim()}>{busy ? "Looking" : "Ask"}</button>
        {error && <p className="error" role="alert">{error}</p>}
      </form>}
      {v.picked && v.reply ? <Answer key={`${v.picked}${v.words}${v.from}${v.to}`} v={v} /> : <ul className="asks">{v.list.map((q) => <li key={q.key}><Link href={open(q.key)}><span className="grow">{q.ask}</span><Icon name="right" size={14} /></Link></li>)}</ul>}
    </div>
  </>;
}
function Answer({ v }: { v: ViewData<"ask"> }) {
  const router = useRouter(), { ai } = useRefs(), r = v.reply!, [f, set] = useState({ words: v.words, from: dMonthYear(v.from), to: dMonthYear(v.to) }), [error, setError] = useState(""), [said, setSaid] = useState(""), words = v.uses.includes("words"), days = v.uses.includes("days");
  const go = () => { const from = parseDate(f.from), to = parseDate(f.to); if (days && (!from || !to)) return setError("Write the days like 1 November 2026"); setError(""); router.push(open(v.picked!, { words: f.words, ...(days ? { from: from!, to: to! } : {}) })); };
  return <section className="sec">
    <div className="between" style={{ alignItems: "center" }}><h2 className="big">{v.title}</h2><Link href="/ask" className="link nowrap">All questions</Link></div>
    {(words || days) && <form className="ask-with" onSubmit={(e) => { e.preventDefault(); go(); }}>
      {words && <Field label="About" value={f.words} onChange={(e) => set({ ...f, words: e.target.value })} placeholder={v.hold ? `Everything, or a word such as ${v.hold}` : "Everything"} />}
      {days && <><Field label="From" value={f.from} onChange={(e) => set({ ...f, from: e.target.value })} /><Field label="To" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} /></>}
      <button className="btn">Show</button>
    </form>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="ask-sum">{r.total && <b>{r.total}</b>}<span className="s">{r.from}</span></div>
    {r.rows.length ? <div className="scroll"><table className="tbl rows flush two-line"><thead className="sr"><tr><th>What</th><th>Figure</th></tr></thead><tbody>{r.rows.map((x, n) => <tr key={n}><th className="t"><Link href={x.href}>{x.label}</Link><span className="s wrap">{x.sub}</span></th><td className="r v1"><b>{x.value}</b></td></tr>)}</tbody></table></div> : <Empty icon="search" title="Nothing found">Try fewer words or other days.</Empty>}
    {r.more > 0 && <p className="s" style={{ marginTop: 10 }}>And {r.more} more, counted in the total.</p>}
    {v.picked === "week" && ai && r.rows.length > 0 && <div style={{ marginTop: 18 }}>{said && <div className="said" style={{ marginBottom: 12 }}><p>{said}</p><span className="s">Written by the assistant from the figures above.</span></div>}<Draft kind="week" label={said ? "Write it again" : "Sum it up in words"} onText={setSaid} /></div>}
  </section>;
}
