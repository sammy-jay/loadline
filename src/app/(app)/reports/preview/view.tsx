"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ReportOptions } from "@/data/report";
import type { Report, Cell, Table } from "@/lib/report-model";
import { tableSizes, textOf } from "@/lib/report-model";
import { useRefs } from "@/components/live";
import { Top } from "@/components/top";
import { Field, Head, LinkBtn, Pick, PopLink } from "@/components/ui";
import { monthName, parseDate, dMonthYear } from "@/lib/dates";
import { PARTS, REPORTS, type Part } from "@/lib/reports";

type Choices = ReportOptions & { period: string };
export function Preview({ r, o, hidden, months, title }: { r: Report; o: Choices; hidden: string[]; months: string[]; title: string }) {
  const { sites, company, contractors, can } = useRefs();
  const router = useRouter();
  const [busy, start] = useTransition();
  const [parts, setParts] = useState<Part[]>(o.parts);
  const [dates, setDates] = useState(o.period === "dates" ? { from: dMonthYear(o.from), to: dMonthYear(o.to) } : null);
  const [error, setError] = useState("");
  const query = (x: Partial<Choices>) => {
    const n = { ...o, parts, ...x }, q = new URLSearchParams({ report: n.report });
    if (n.period === "dates") { q.set("from", n.from); q.set("to", n.to); } else q.set("period", n.period);
    if (n.siteId) q.set("site", String(n.siteId));
    if (n.contractorId) q.set("contractor", String(n.contractorId));
    if (n.showIn !== "USD") q.set("money", n.showIn);
    if (n.parts.join() !== REPORTS[n.report].parts.join()) q.set("parts", n.parts.join(","));
    return q.toString();
  };
  const go = (x: Partial<Choices>) => start(() => router.replace(`/reports/preview?${query(x)}`, { scroll: false }));
  const tick = (p: Part) => { const next = (Object.keys(PARTS) as Part[]).filter((x) => (x === p ? !parts.includes(p) : parts.includes(x))); setParts(next); go({ parts: next }); };
  const setDay = () => {
    const from = parseDate(dates!.from), to = parseDate(dates!.to);
    if (!from || !to) return setError("Type both dates, such as 1 December 2026");
    setError(""); go({ period: "dates", from, to });
  };
  const file = (format: string) => `/api/reports?${query({})}&format=${format}`;
  return <>
    <Top title={title}><LinkBtn href="/reports">All reports</LinkBtn>{can.schedule && <PopLink m="schedule" to={o.report} className="btn">Schedule</PopLink>}<a className="btn" href={file("excel")}>Download Excel</a><a className="btn primary" href={file("pdf")}>Download PDF</a></Top>
    <div className="split report">
      <div className="opts"><section className="sec-table">
        <Head title="Options" />
        <div style={{ display: "grid", gap: 14, marginTop: 12 }}>
          <Pick label="Period" value={dates ? "dates" : o.period} onChange={(e) => { const v = e.target.value; setError(""); if (v === "dates") setDates({ from: dMonthYear(o.from), to: dMonthYear(o.to) }); else { setDates(null); go({ period: v }); } }}
            options={[...(months.some((m) => m.startsWith(o.period)) || o.period === "7d" || o.period === "dates" ? [] : [[o.period, `${monthName(`${o.period}-01`)} ${o.period.slice(0, 4)}`] as [string, string]]), ...months.map((m): [string, string] => [m.slice(0, 7), `${monthName(m)} ${m.slice(0, 4)}`]), ["7d", "Last 7 days"], ["dates", "Choose dates"]]} />
          {dates && <form onSubmit={(e) => { e.preventDefault(); setDay(); }} style={{ display: "grid", gap: 10 }}><Field label="From" value={dates.from} onChange={(e) => setDates({ ...dates, from: e.target.value })} /><Field label="To" value={dates.to} onChange={(e) => setDates({ ...dates, to: e.target.value })} />{error && <p className="error" role="alert">{error}</p>}<button className="btn">Use these dates</button></form>}
          <Pick label="Sites" value={o.siteId ?? ""} onChange={(e) => go({ siteId: +e.target.value || null })} options={[["", `All of ${company.field}`], ...[...sites].sort((a, b) => (a.kind === b.kind ? a.id - b.id : a.kind === "field" ? -1 : 1)).map((s): [number, string] => [s.id, s.name])]} />
          {can.seeMoney && (o.report === "statement" || o.contractorId) && <Pick label="Contractor" value={o.contractorId ?? ""} onChange={(e) => go({ contractorId: +e.target.value || null })} options={[["", "Everyone, one page each"], ...contractors.map((c): [number, string] => [c.id, c.name])]} />}
          <Pick label="Show money in" value={o.showIn} onChange={(e) => go({ showIn: e.target.value as Choices["showIn"] })} options={[["USD", "US dollars"], ["NGN", "Naira"], ["billed", "As billed"]]} />
          <div><div className="b" style={{ marginBottom: 4 }}>Include</div>{(Object.entries(PARTS) as [Part, string][]).filter(([p]) => !hidden.includes(p)).map(([p, label]) => <label key={p} className="check"><input type="checkbox" checked={parts.includes(p)} onChange={() => tick(p)} />{label}</label>)}</div>
        </div>
      </section></div>
      <div className="desk grow min0" aria-busy={busy} style={{ opacity: busy ? 0.6 : 1 }}>{r.pages.map((blocks, n) => (
        <article key={n} className="page" aria-label={`Page ${n + 1} of ${r.pages.length}`}>
          <div className="page-top"><div><div className="b" style={{ fontSize: 16, lineHeight: 1.15 }}>{r.title}</div><div>{r.place}, {r.period}</div></div><div className="s" style={{ textAlign: "right" }}>{r.company}<br />Page {n + 1} of {r.pages.length}</div></div>
          {blocks.map((b, i) => b.k === "lead" ? <p key={i} className="b" style={{ fontSize: 13, lineHeight: 1.3 }}>{b.text}</p>
            : b.k === "note" ? <div key={i} className="s">{b.text}</div>
              : b.k === "figures" ? <div key={i} className="figs">{b.items.map((f) => <div key={f.label}><div className="s">{f.label}</div><div className="fig">{textOf(f.cell)}</div></div>)}</div>
                : b.k === "bars" ? <Bars key={i} title={b.title} items={b.items} /> : <Sheet key={i} t={b} />)}
        </article>))}
      </div>
    </div>
  </>;
}

function Bars({ title, items }: { title: string; items: { label: string; shown: string; value: number }[] }) {
  const most = Math.max(1, ...items.map((i) => i.value)), many = items.length > 7;
  return <div><h3 className="b">{title}</h3><div className="wbars" style={many ? { gap: 6, fontSize: 9 } : undefined}>{items.map((i) => <div key={i.label}><b className="b">{i.shown}</b><i style={{ height: Math.max(1, Math.round((i.value / most) * 72)) }} /><span>{i.label}</span></div>)}</div></div>;
}
function Sheet({ t }: { t: Table }) {
  const show = (c: Cell, n: number) => (typeof c !== "string" && c.bold ? <b>{c.v}</b> : textOf(c) || (n ? "" : " ")), z = tableSizes(t.dense);
  return <div style={t.dense ? { marginTop: z.gap - 22 } : undefined}><h3 className="b" style={{ marginBottom: t.dense ? 4 : 6 }}>{t.title}</h3>{t.rows.length === 0 ? <p className="m">{t.empty}</p>
    : <div className="scroll"><table className={`tbl end${t.dense ? " dense" : ""}`} style={{ "--h": `${z.row}px`, tableLayout: "fixed" } as never}>
      <thead><tr>{t.cols.map((c, n) => <th key={n} className={c.r ? "r" : undefined} style={{ width: `${c.w}%` }}>{c.h}</th>)}</tr></thead>
      <tbody>{t.rows.map((row, n) => <tr key={n}>{row.map((c, m) => { const T = m ? "td" : "th"; return <T key={m} className={t.cols[m].r ? "r" : "clip"} title={textOf(c).length > 24 ? textOf(c) : undefined}>{show(c, m)}</T>; })}</tr>)}{t.total && <tr className="total">{t.total.map((c, m) => { const T = m ? "td" : "th"; return <T key={m} className={t.cols[m].r ? "r" : undefined}>{show(c, m)}</T>; })}</tr>}</tbody>
    </table></div>}</div>;
}
