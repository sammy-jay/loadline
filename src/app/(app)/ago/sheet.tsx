"use client";
import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import type { AgoService } from "@/data/tables";
import { useLive } from "@/components/live";
import { PopLink, Seg } from "@/components/ui";
import type { AgoUse } from "@/lib/ago";
import { dayNumber, dMonth, weekdayShort } from "@/lib/dates";
import { num, parseNumber } from "@/lib/format";

type Change = { on: string; serviceId: number; litres: number | null; /** What the cell held when it was opened. */ was: number | null };
type Props = { siteId: number; days: string[]; services: AgoService[]; cells: Map<string, AgoUse>; used: Map<string, number>; pending: Set<string>; left: Map<string, number> };

/** Days down the side, services along the top. Every cell can be typed in, and a block copied from Excel can be pasted. */
export function Sheet({ siteId, days, services, cells, used, pending, left }: Props) {
  const { refs: { today, can }, act, toast } = useLive();
  const box = useRef<HTMLDivElement>(null), line = useRef<Promise<unknown>>(Promise.resolve());
  const [state, setState] = useState<"" | "saving" | "saved">("");
  // On a phone the days read as a list, and the whole sheet is one tap away.
  const [grid, setGrid] = useState(false);
  // The newest days are what people come for.
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [grid]);

  /** Saves one day at a time and in order, so two quick changes never cross. */
  const save = useCallback((changes: Change[]) => {
    const byDay = new Map<string, Change[]>();
    for (const c of changes) byDay.set(c.on, [...(byDay.get(c.on) ?? []), c]);
    setState("saving");
    const run = line.current.then(async () => {
      for (const [on, own] of byDay) {
        const one = own.length === 1 ? services.find((s) => s.id === own[0].serviceId)?.name : null;
        const r = await act("ago.log", { siteId, on, lines: own.map(({ serviceId, litres }) => ({ serviceId, litres })) }, { quiet: true, was: Object.fromEntries(own.map((c) => [`line:${c.serviceId}`, c.was])), describe: { title: one ? `AGO used, ${one}${own[0].litres === null ? " cleared" : ` ${num(own[0].litres)} L`}` : "AGO used", sub: dMonth(on), where: "AGO tracker" } });
        if (!r.ok) { setState(""); toast(r.error, "bad"); return false; }
      }
      setState("saved");
      return true;
    });
    line.current = run;
    return run;
  }, [act, services, siteId, toast]);

  const split = (on: string) => services.reduce((n, s) => n + (cells.get(`${on}:${s.id}`)?.litres ?? 0), 0);
  const loose = days.some((d) => (used.get(d) ?? 0) - split(d) > 0.5);
  const recorded = days.filter((d) => (used.get(d) ?? 0) > 0), full = recorded.filter((d) => d < today), over = full.length ? full : recorded;
  const sum = (pick: (d: string) => number, list = days) => list.reduce((n, d) => n + pick(d), 0);
  const mean = (pick: (d: string) => number) => (over.length ? num(Math.round(sum(pick, over) / over.length)) : "");
  const columns: [key: string, pick: (d: string) => number][] = [...services.map((s): [string, (d: string) => number] => [String(s.id), (d) => cells.get(`${d}:${s.id}`)?.litres ?? 0]), ...(loose ? [["loose", (d: string) => (used.get(d) ?? 0) - split(d)] as [string, (d: string) => number]] : []), ["total", (d) => used.get(d) ?? 0]];

  return <>
    <div className="ph day-switch"><Seg label="Show as" value={grid ? "sheet" : "days"} onPick={(k) => setGrid(k === "sheet")} items={[["days", "Day by day"], ["sheet", "Whole sheet"]]} /></div>
    {!grid && <ol className="ph day-lines">{[...days].reverse().map((d) => {
      const total = used.get(d) ?? 0, parts = services.map((s) => ({ s, n: cells.get(`${d}:${s.id}`)?.litres ?? 0 })).filter((x) => x.n > 0).sort((x, y) => y.n - x.n);
      const inside = <><span className="day-mark"><b>{dayNumber(d)}</b>{weekdayShort(d)}</span><span className="grow min0"><b>{total ? `${num(total)} L` : d === today ? "Nothing recorded yet" : "Nothing recorded"}</b>{parts.length > 0 && <span className="s">{parts.map((x) => `${x.s.name} ${num(x.n)}`).join(", ")}</span>}{total > 0 && !parts.length && <span className="s">Not split by service</span>}</span>{left.has(d) && <span className="s day-left"><b>{num(left.get(d)!)}</b>left</span>}</>;
      const cls = `${d === today ? "now" : ""}${total ? "" : " none"}`;
      return <li key={d} className={cls}>{can.ago ? <PopLink m="ago-log" id={siteId} to={d} className="day-line" aria-label={`Record use for ${dMonth(d)}`}>{inside}</PopLink> : <div className="day-line">{inside}</div>}</li>; })}</ol>}
    <div className={`grid-box${grid ? "" : " wide-only"}`} ref={box}>
      <table className="day-sheet" aria-label="Litres of AGO used, by day and service">
        <thead><tr><th scope="col" className="day">Day</th>{services.map((s) => <th key={s.id} scope="col">{s.name}</th>)}{loose && <th scope="col" title="Recorded for the whole day, before it was kept by service">Not split</th>}<th scope="col" className="total">Total</th><th scope="col" className="left">Left in tanks</th></tr></thead>
        <tbody>{days.map((d, row) => { const total = used.get(d); return (
          <tr key={d} className={d === today ? "now" : undefined}>
            <th scope="row" className="day">{can.ago ? <PopLink m="ago-log" id={siteId} to={d} className="quiet" aria-label={`Record use for ${dMonth(d)}`}><b>{dayNumber(d)}</b><span>{d === today ? "Today" : weekdayShort(d)}</span></PopLink> : <span className="quiet"><b>{dayNumber(d)}</b><span>{d === today ? "Today" : weekdayShort(d)}</span></span>}</th>
            {services.map((s, col) => { const u = cells.get(`${d}:${s.id}`); return can.ago
              ? <Cell key={s.id} row={row} col={col} value={u?.litres} note={u?.note} waits={pending.has(`${d}:${s.id}`)} label={`${s.name}, ${dMonth(d)}`} onSave={(litres, was) => save([{ on: d, serviceId: s.id, litres, was }])}
                  onBlock={(rows) => { const all = rows.flatMap((r, y) => r.flatMap((v, x): Change[] => (days[row + y] && services[col + x] ? [{ on: days[row + y], serviceId: services[col + x].id, litres: v, was: cells.get(`${days[row + y]}:${services[col + x].id}`)?.litres ?? null }] : []))); if (all.length) void save(all).then((ok) => ok && toast(`${num(all.length)} cells filled in`)); }} />
              : <td key={s.id} className={u?.note ? "noted" : undefined} title={u?.note ?? undefined}>{u ? num(u.litres) : ""}</td>; })}
            {loose && <td className="m">{(used.get(d) ?? 0) - split(d) > 0.5 ? num((used.get(d) ?? 0) - split(d)) : ""}</td>}
            <td className="total">{total ? num(total) : ""}</td><td className="left">{left.has(d) ? num(left.get(d)!) : ""}</td>
          </tr>); })}</tbody>
        <tfoot>
          <tr><th scope="row" className="day">Total</th>{columns.map(([k, pick]) => <td key={k} className={k === "total" ? "total" : undefined}>{num(sum(pick))}</td>)}<td className="left" /></tr>
          <tr><th scope="row" className="day">Average</th>{columns.map(([k, pick]) => <td key={k} className={k === "total" ? "total" : undefined}>{mean(pick)}</td>)}<td className="left" /></tr>
        </tfoot>
      </table>
    </div>
    <p className={`grid-foot${grid ? "" : " wide-only"}`}><span>Litres. {can.ago ? "Click a cell to type, or paste a block from Excel. A corner mark means there is a note." : "A corner mark means there is a note."}</span><span role="status">{state === "saving" ? "Saving" : state === "saved" ? "Saved" : ""}</span></p>
  </>;
}

function Cell({ row, col, value, note, waits, label, onSave, onBlock }: { row: number; col: number; value?: number; note?: string | null; waits: boolean; label: string; onSave(litres: number | null, was: number | null): Promise<boolean>; onBlock(rows: (number | null)[][]): void }) {
  const [typed, setTyped] = useState<string | null>(null), [bad, setBad] = useState(false);
  // What was just saved stays in view until the page has the new figures.
  const [sent, setSent] = useState<{ was?: number; now: number | null } | null>(null);
  if (sent && sent.was !== value) setSent(null);
  const now = sent ? sent.now ?? undefined : value;
  const drop = useRef(false), start = useRef<number | null>(null);
  const go = (el: HTMLInputElement, y: number, x: number) => {
    const to = el.closest("table")!.querySelector<HTMLInputElement>(`input[data-at="${row + y}:${col + x}"]`);
    if (to) to.focus(); else el.blur();
  };
  const leave = () => {
    const text = typed;
    if (drop.current || text === null) { drop.current = false; setTyped(null); setBad(false); return; }
    const n = text.trim() ? parseNumber(text) : null;
    if (text.trim() && (n === null || n < 0)) { setBad(true); return; }
    setTyped(null); setBad(false);
    if (n === start.current) return;
    setSent({ was: value, now: n });
    void onSave(n, start.current).then((ok) => { if (!ok) setSent(null); });
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    const el = e.currentTarget, all = el.selectionStart === 0 && el.selectionEnd === el.value.length;
    const step = { Enter: [e.shiftKey ? -1 : 1, 0], ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: all || el.selectionEnd === 0 ? [0, -1] : null, ArrowRight: all || el.selectionStart === el.value.length ? [0, 1] : null }[e.key];
    if (e.key === "Escape") { drop.current = true; el.blur(); }
    if (step) { e.preventDefault(); go(el, step[0], step[1]); }
  };
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text/plain").replace(/\r?\n$/, "");
    if (!/[\t\n]/.test(text)) return;
    e.preventDefault();
    const rows = text.split(/\r?\n/).map((r) => r.split("\t").map((v) => (v.trim() ? parseNumber(v) ?? NaN : null)));
    if (rows.flat().some((v) => v !== null && !(v >= 0))) { setBad(true); return; }
    drop.current = true; e.currentTarget.blur(); onBlock(rows);
  };
  return <td className={`cell-in${note ? " noted" : ""}${waits ? " waits" : ""}${bad ? " bad" : ""}`} title={[bad ? "Litres must be a number" : "", note, waits ? "Waiting for a connection" : ""].filter(Boolean).join(". ") || undefined}>
    <input data-at={`${row}:${col}`} aria-label={label} aria-invalid={bad} inputMode="decimal" autoComplete="off" value={typed ?? (now === undefined ? "" : num(now))}
      onFocus={(e) => { const el = e.currentTarget; if (!bad) { start.current = now ?? null; setTyped(now === undefined ? "" : String(now)); } requestAnimationFrame(() => el.select()); }} onChange={(e) => { setTyped(e.target.value); setBad(false); }} onBlur={leave} onKeyDown={key} onPaste={paste} />
  </td>;
}
