"use client";
import type { AgoService } from "@/data/tables";
import { useRefs } from "@/components/live";
import { Empty, Head, useChoice } from "@/components/ui";
import type { AgoUse } from "@/lib/ago";
import { dayNumber, dMonth, wdm } from "@/lib/dates";
import { litres, num } from "@/lib/format";

/** A round number at or above the highest bar, in four even steps. */
function scale(most: number) {
  const step = [1, 2, 2.5, 5, 10].map((n) => n * 10 ** Math.floor(Math.log10(Math.max(most, 4) / 4))).find((n) => n * 4 >= most)!;
  return step * 4;
}

export function OverTime({ days, services, cells, used }: { days: string[]; services: AgoService[]; cells: Map<string, AgoUse>; used: Map<string, number> }) {
  const { today } = useRefs();
  const [picked, pick] = useChoice<string>("service", "");
  const total = days.reduce((n, d) => n + (used.get(d) ?? 0), 0);
  if (!total) return <Empty icon="chart" title="Nothing recorded this month">Once each day&apos;s use is on the sheet, this shows how it rises and falls.</Empty>;
  const all = { id: "", name: "All services", of: (d: string) => used.get(d) ?? 0 };
  const list = [all, ...services.map((s) => ({ id: String(s.id), name: s.name, of: (d: string) => cells.get(`${d}:${s.id}`)?.litres ?? 0 }))];
  const now = list.find((s) => s.id === picked) ?? all;
  const past = days.filter((d) => d < today && (used.get(d) ?? 0) > 0), over = past.length ? past : days.filter((d) => used.get(d));
  const sum = (s: typeof all) => days.reduce((n, d) => n + s.of(d), 0), mean = over.reduce((n, d) => n + now.of(d), 0) / over.length;
  const most = Math.max(...days.map(now.of)), top = days.find((d) => now.of(d) === most)!, axis = scale(most);
  return (
    <div className="over-time">
      <section>
        <Head title={now.name} /><p className="m">{sum(now) ? <>{litres(mean)} a day on average. The most was {litres(most)} on {dMonth(top)}.</> : "Nothing recorded this month."}</p>
        <div className="scroll"><div className="use-chart" role="img" aria-label={`${now.name}, litres used each day. ${days.map((d) => `${wdm(d)} ${num(now.of(d))}`).join(", ")}`}>
          {[4, 3, 2, 1, 0].map((n) => <div key={n} className="rule" style={{ bottom: `${n * 25}%` }}><span>{num((axis / 4) * n, 1)}</span></div>)}
          {mean > 0 && <div className="rule mean" style={{ bottom: `${(mean / axis) * 100}%` }}><span>Average</span></div>}
          <div className="bars">{days.map((d) => <div key={d}><i className={d === today ? "today" : undefined} style={{ height: `${(now.of(d) / axis) * 100}%` }} /><span className="tip"><b>{litres(now.of(d))}</b>{wdm(d)}{d === today ? ", so far" : ""}</span></div>)}</div>
        </div>
        <div className="use-days">{days.map((d) => <span key={d}>{dayNumber(d)}</span>)}</div></div>
      </section>
      <section>
        <Head title="By service" />
        <div className="minis">{list.map((s) => { const own = sum(s), high = Math.max(1, ...days.map(s.of)); return (
          <button key={s.id} aria-pressed={s === now} onClick={() => pick(s.id)}>
            <span className="between"><b>{s.name}</b><span className="m">{s === all ? "" : own / total < 0.01 && own ? "under 1%" : `${Math.round((own / total) * 100)}%`}</span></span>
            <span className="mini-n">{litres(own)}</span>
            <span className="mini" aria-hidden="true">{days.map((d) => <i key={d} style={{ height: `${Math.max(s.of(d) ? 6 : 0, (s.of(d) / high) * 100)}%` }} />)}</span>
          </button>); })}</div>
        <p className="s">Each small chart has its own scale. Pick one to see it large.</p>
      </section>
    </div>
  );
}
