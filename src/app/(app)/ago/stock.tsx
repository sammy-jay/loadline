"use client";
import type { AgoDip } from "@/data/tables";
import { useRefs } from "@/components/live";
import { Empty, Head, PopLink } from "@/components/ui";
import { dayNumber, dayOrToday, dm, monthName, wdm, weekdayShort } from "@/lib/dates";
import { kilo, litres, num, signed } from "@/lib/format";
import type { Site } from "./view";

export type Tank = { id: number; siteId: number; capacity: number; name: string; litres: number; dip: { on: string; litres: number; records: number } | null };
const HIGH = 210;

export function Stock({ a, dips, tanks, monthFrom }: { a: Site; dips: AgoDip[]; tanks: Tank[]; monthFrom: string }) {
  const { today, company, can } = useRefs();
  const past = a.days.filter((d) => d.on < today).slice(-6), days = [...a.days].reverse().slice(0, 14);
  const axis = Math.max(20000, Math.ceil(Math.max(a.capacity, a.litres, ...past.map((d) => d.closing)) / 20000) * 20000), y = (n: number) => Math.floor((n / axis) * HIGH);
  const bars = [...past.map((d) => ({ on: d.on, label: `${weekdayShort(d.on)} ${dayNumber(d.on)}`, n: d.closing, plan: false })), { on: today, label: "Now", n: a.litres, plan: false }, ...a.forecast.slice(0, 5).map((d) => ({ on: d.on, label: `${weekdayShort(d.on)} ${dayNumber(d.on)}`, n: d.litres, plan: true }))];
  const got = a.deliveries.filter((d) => d.on >= monthFrom);
  const read = (on: string) => { const own = a.tanks.map((x) => dips.find((d) => d.tankId === x.id && d.on === on)).filter((d) => d); return own.length === a.tanks.length ? own.reduce((n, d) => n + d!.litres, 0) : null; };
  return <div className="main">
    <section className="sec">
      <Head title="Tanks">{can.ago && <PopLink m="dip">Check a tank with a dip</PopLink>}</Head>
      <div className="cards">{tanks.slice().sort((x, z) => (z.siteId === a.site.id ? 1 : 0) - (x.siteId === a.site.id ? 1 : 0) || x.id - z.id).map((x) => { const off = x.dip ? x.dip.litres - x.dip.records : 0; return (
        <div key={x.id}><div className="between"><b>{x.name}</b><span className="m">{Math.round((x.litres / x.capacity) * 100)}%</span></div><div className="big">{litres(x.litres)}</div>
          <div className="bar"><div style={{ width: `${Math.round((x.litres / x.capacity) * 100)}%` }} /></div>
          <div className="s">{x.dip ? <>Dipped {dm(x.dip.on)}: {num(x.dip.litres)}{off <= -100 ? <span className="red"> ({num(-off)} short)</span> : ""}</> : "Not dipped yet"}</div></div>); })}</div>
    </section>
    <section className="sec">
      <Head title="Stock and forecast"><span className="s">Dashed bars are the forecast. The yellow line is the {litres(company.agoMinimum)} minimum.</span></Head>
      <div className="scroll"><div className="chart" role="img" aria-label={`${bars.map((b) => `${b.label} ${kilo(b.n)}${b.plan ? " forecast" : ""}`).join(", ")}`}>
        <div className="plot" style={{ height: HIGH }}>
          {[0, 1, 2, 3, 4].map((n) => (axis / 4) * n).filter((v) => Math.abs(v - company.agoMinimum) > axis / 40).map((v) => <div key={v} className="rule" style={{ bottom: y(v) }}><span>{+(v / 1000).toFixed(1)}k</span></div>)}
          <div className="rule min" style={{ bottom: y(company.agoMinimum) }}><span>{+(company.agoMinimum / 1000).toFixed(1)}k</span></div>
          <div className="cols">{bars.map((b) => <div key={b.label}><span className={b.n < company.agoMinimum ? "red" : undefined}>{kilo(b.n)}</span><i className={`${b.n < company.agoMinimum ? "red" : ""}${b.plan ? " plan" : ""}`} style={{ height: y(b.n) }} /></div>)}</div>
        </div>
        <div className="days">{bars.map((b) => <span key={b.label} className={b.label === "Now" ? "now" : undefined}>{b.label}</span>)}</div>
      </div></div>
    </section>
    <section className="sec">
      <Head title={`Received in ${monthName(monthFrom)}`}>{can.ago && <PopLink m="ago-in">Record AGO in</PopLink>}</Head>
      {got.length ? <div className="scroll"><table className="tbl end fits rows flush"><thead><tr><th style={{ width: "24%" }}>Date</th><th style={{ width: "34%" }}>Supplier</th><th style={{ width: "22%" }}>Waybill</th><th className="r" style={{ width: "20%" }}>Litres</th></tr></thead>
        <tbody>{got.map((d) => <tr key={d.id}><th className="t"><span className="b5">{wdm(d.on)}</span><span className="ph">{[d.supplier, d.waybill].filter(Boolean).join(", ")}</span></th><td>{d.supplier}</td><td className="m">{d.waybill}</td><td className="r v1"><b>{num(d.litres)}</b></td></tr>)}</tbody></table></div> : <p className="m">Nothing yet this month.</p>}
    </section>
    <section className="sec">
      <Head title="Opening and closing stock" />
      {days.length ? <div className="scroll"><table className="tbl end rows flush">
        <thead><tr>{([["Date", 16], ["Opening", 14], ["Received", 14], ["Used", 14], ["Left", 14], ["Dip reading", 14], ["Difference", 14]] as [string, number][]).map(([h, w], n) => <th key={h} className={n ? "r" : undefined} style={{ width: `${w}%` }}>{h}</th>)}</tr></thead>
        <tbody>{days.map((d) => { const dip = read(d.on), gap = dip === null ? 0 : dip - d.closing; return (
          <tr key={d.on}><th className="t"><span className="b5">{dayOrToday(d.on, today)}</span><span className="ph">Opened with {num(d.opening)}, used {num(d.used)}{d.received ? `, received ${num(d.received)}` : ""}</span>{dip !== null && <span className={`ph${gap <= -100 ? " red" : ""}`}>Dip read {num(dip)}{gap ? `, ${signed(gap)}` : ", as expected"}</span>}</th><td className="r">{num(d.opening)}</td><td className="r">{d.received ? num(d.received) : ""}</td><td className="r">{num(d.used)}</td><td className="r v1"><b>{num(d.closing)}</b><span className="pi m"> left</span></td>
            <td className="r">{dip === null ? "" : num(dip)}</td><td className="r">{dip !== null && (gap <= -100 ? <span className="red b">{signed(gap)}</span> : signed(gap))}</td></tr>); })}</tbody></table></div>
        : <Empty icon="fuel" title="No days recorded yet">Record what was used each day to see the average and the forecast.</Empty>}
    </section>
  </div>;
}
