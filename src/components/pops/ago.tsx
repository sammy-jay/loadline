"use client";
import { useState } from "react";
import { Icon } from "../icons";
import { useLive } from "../live";
import { Field, Pick, Suggest } from "../ui";
import { Gone, PopForm, lacks } from "./base";
import { leftToSplit, withWaitingUse, type AgoLine } from "@/lib/ago";
import { addDays, dMonth, weekday } from "@/lib/dates";
import { firstWord, num, parseNumber } from "@/lib/format";

export function AgoIn() {
  const { refs, act } = useLive();
  const { tanks, sites, contractors, ago } = refs;
  const [f, set] = useState({ litres: "", waybill: "", tankId: tanks[0]?.id ?? 0, supplier: contractors.find((c) => /ago/i.test(c.service))?.name ?? "" });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const tank = tanks.find((x) => x.id === +f.tankId);
  if (!tank) return <Gone what="tank" />;
  const site = sites.find((s) => s.id === tank.siteId)!;
  const room = ago.find((a) => a.siteId === tank.siteId)?.room ?? tanks.filter((x) => x.siteId === tank.siteId).reduce((s, x) => s + x.capacity - x.litres, 0);
  const l = parseNumber(f.litres);
  return (
    <PopForm title="Record AGO in" submit="Record AGO" run={async () => (l === null ? "Litres received must be a number" : lacks([[f.supplier, "the supplier"]], [[l, "The litres received"]]) ?? act("ago.in", { ...f, tankId: +f.tankId, litres: l }, { done: `${num(l)} L recorded`, describe: { title: `AGO received, ${num(l)} L`, sub: f.waybill ? `Waybill ${f.waybill}` : tank.name, where: "AGO tracker" } }))}>
      <div className="grid2"><Field label="Litres received" value={f.litres} onChange={on("litres")} inputMode="decimal" autoFocus /><Field label="Waybill number" value={f.waybill} onChange={on("waybill")} /></div>
      <div className="grid2"><Pick label="Tank" value={f.tankId} onChange={on("tankId")} options={tanks.map((x) => [x.id, x.name])} /><Suggest label="Supplier" options={contractors.map((c) => c.name)} value={f.supplier} onChange={on("supplier")} /></div>
      <div className={`note${l && l > room ? " red" : ""}`}>Room for {num(room)} L at {site.name}{l && l > tank.capacity - tank.litres && l <= room ? `. ${tank.name} fills up first, the rest goes in the other tanks.` : ""}</div>
    </PopForm>
  );
}
export function AgoDip({ id }: { id?: number }) {
  const { refs, act } = useLive();
  const { tanks } = refs;
  const [f, set] = useState({ tankId: id ?? tanks[0]?.id ?? 0, litres: "" });
  const tank = tanks.find((x) => x.id === +f.tankId);
  if (!tank) return <Gone what="tank" />;
  const l = parseNumber(f.litres), d = l === null ? 0 : l - tank.litres;
  return (
    <PopForm title="Record dip reading" submit="Save reading" run={async () => (l === null ? "The reading must be a number" : act("ago.dip", { tankId: tank.id, litres: l }, { done: "Reading saved", describe: { title: `Dip reading, ${tank.name.replace(/^.*(tank \w+)$/i, "$1")}, ${num(l)} L`, where: "AGO tracker" } }))}>
      <div className="grid2"><Pick label="Tank" value={f.tankId} onChange={(e) => set({ ...f, tankId: +e.target.value })} options={tanks.map((x) => [x.id, x.name])} /><Field label="Reading in litres" value={f.litres} onChange={(e) => set({ ...f, litres: e.target.value })} inputMode="decimal" autoFocus /></div>
      <div className="note">{l === null ? `${num(tank.litres)} L by the records` : d === 0 ? "The same as the records" : `${num(Math.abs(d))} L ${d < 0 ? "below" : "above"} the records`}</div>
    </PopForm>
  );
}
type Entry = { litres: string; note: string };
/** The end of a day: what each service used, on one form. */
export function AgoLog({ id, to }: { id?: number; to?: string }) {
  const { refs, act, waiting } = useLive();
  const { today } = refs;
  const places = refs.sites.filter((s) => refs.ago.some((a) => a.siteId === s.id));
  const [siteId, setSite] = useState(id ?? places[0]?.id ?? 0);
  const [on, setDay] = useState(to && to <= today && /^\d{4}-\d{2}-\d{2}$/.test(to) ? to : today);
  const [typed, setTyped] = useState<Record<string, Entry & { was: Entry }>>({});
  const [extra, setExtra] = useState<(Entry & { name: string })[]>([]);
  const [dips, setDips] = useState<Record<number, string>>({});
  const [cleared, setCleared] = useState<number | null>(null);
  const site = refs.ago.find((a) => a.siteId === siteId), tanks = refs.tanks.filter((x) => x.siteId === siteId);
  if (!site || !tanks.length) return <Gone what="site" />;
  const first = addDays(today, -31), { uses, used } = withWaitingUse(siteId, refs.services, site.uses, site.days, waiting);
  const own = uses.filter((u) => u.on === on), before = uses.filter((u) => u.on === addDays(on, -1));
  const services = refs.services.filter((s) => !s.hidden || own.some((u) => u.serviceId === s.id));
  const saved = (sid: number): Entry => { const u = own.find((x) => x.serviceId === sid); return { litres: u ? String(u.litres) : "", note: u?.note ?? "" }; };
  const now = (sid: number) => typed[sid] ?? saved(sid);
  const set = (sid: number, k: keyof Entry) => (e: { target: { value: string } }) => setTyped({ ...typed, [sid]: { ...now(sid), was: typed[sid]?.was ?? saved(sid), [k]: e.target.value } });
  const read = (v: string) => (v.trim() ? parseNumber(v) : 0);
  const split = [...services.map((s) => read(now(s.id).litres)), ...extra.map((x) => read(x.litres))].reduce<number>((n, v) => n + (v ?? 0), 0);
  const was = used.get(on) ?? 0, wasSplit = own.reduce((n, u) => n + u.litres, 0), loose = cleared !== null ? 0 : leftToSplit(was, wasSplit, split), total = split + loose, left = site.litres - (total - was);
  const dirty = Object.keys(typed).length > 0 || extra.length > 0 || Object.values(dips).some(Boolean);
  const move = (day: string, place = siteId) => {
    if (!day || day > today || day < first) return;
    if (dirty && !confirm("Leave this day without saving what you typed?")) return;
    setTyped({}); setExtra([]); setDips({}); setCleared(null); setDay(day); setSite(place);
  };
  const run = async () => {
    const lines: AgoLine[] = [], seen: Record<string, unknown> = cleared !== null ? { rest: cleared } : {}, bad = (what: string) => `${what} must be a number`;
    for (const s of services) {
      const x = now(s.id), y = typed[s.id]?.was ?? saved(s.id), n = x.litres.trim() ? parseNumber(x.litres) : null;
      if (x.litres.trim() && (n === null || n < 0)) return bad(`Litres for ${s.name}`);
      if (n === null && x.note.trim()) return `Fill in the litres for ${s.name}, or clear its note`;
      if (n !== (y.litres ? +y.litres : null) || x.note.trim() !== y.note) { lines.push({ serviceId: s.id, litres: n, note: x.note }); seen[`line:${s.id}`] = y.litres ? +y.litres : null; seen[`note:${s.id}`] = y.note || null; }
    }
    for (const x of extra) {
      if (!x.name.trim() && !x.litres.trim()) continue;
      const n = parseNumber(x.litres);
      if (!x.name.trim()) return "Name the service you added";
      if (n === null || n < 0) return bad(`Litres for ${x.name}`);
      lines.push({ name: x.name, litres: n, note: x.note });
    }
    const checks: { tankId: number; litres: number }[] = [];
    if (on === today) for (const x of tanks) if (dips[x.id]?.trim()) { const n = parseNumber(dips[x.id]); if (n === null) return bad(`The reading for ${x.name}`); checks.push({ tankId: x.id, litres: n }); }
    if (!lines.length && !checks.length && !(cleared !== null && was > wasSplit)) return own.length ? "Nothing has changed yet" : "Fill in the litres for at least one service";
    return act("ago.log", { siteId, on, lines, ...(cleared !== null ? { rest: 0 } : {}), ...(checks.length ? { dips: checks } : {}) }, { was: seen, done: `${num(total)} L recorded for ${on === today ? "today" : dMonth(on)}`, describe: { title: `AGO used, ${num(total)} L`, sub: dMonth(on), where: "AGO tracker" } });
  };
  return (
    <PopForm title={on === today ? "Today's AGO use" : `AGO used on ${dMonth(on)}`} sub={places.length > 1 ? undefined : places[0]?.name} width={600} submit="Save the day" run={run}>
      <div className="day-bar">
        <button type="button" className="btn square" aria-label="Day before" disabled={on <= first} onClick={() => move(addDays(on, -1))}><Icon name="left" size={14} /></button>
        <input type="date" className="input auto" aria-label="Day" value={on} min={first} max={today} onChange={(e) => move(e.target.value)} />
        <button type="button" className="btn square" aria-label="Day after" disabled={on >= today} onClick={() => move(addDays(on, 1))}><Icon name="right" size={14} /></button>
        <span className="m">{on === today ? "Today" : weekday(on)}</span><span className="grow" />
        {places.length > 1 && <select className="input auto" aria-label="Site" value={siteId} onChange={(e) => move(on, +e.target.value)}>{places.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
      </div>
      <div className="use-form">
        <div className="use-row head"><span>Service</span><span className="r">Litres</span><span>Note, if it helps</span></div>
        {services.map((s, n) => { const y = before.find((u) => u.serviceId === s.id); return (
          <div key={`${on}:${s.id}`} className="use-row"><span><b>{s.name}</b>{y && <span className="s">{num(y.litres)} L the day before</span>}</span>
            <input className="input r" inputMode="decimal" autoComplete="off" aria-label={`${s.name}, litres`} value={now(s.id).litres} onChange={set(s.id, "litres")} autoFocus={n === 0} />
            <input className="input" autoComplete="off" aria-label={`${s.name}, note`} maxLength={120} placeholder={["Which truck", "What was cleaned"][n - 3] ?? "Note, if any"} value={now(s.id).note} onChange={set(s.id, "note")} /></div>); })}
        {extra.map((x, n) => { const put = (k: "name" | keyof Entry) => (e: { target: { value: string } }) => setExtra(extra.map((y, i) => (i === n ? { ...y, [k]: e.target.value } : y))); return (
          <div key={n} className="use-row"><input className="input" aria-label="New service" placeholder="Name of the service" maxLength={40} value={x.name} onChange={put("name")} autoFocus /><input className="input r" inputMode="decimal" aria-label="New service, litres" value={x.litres} onChange={put("litres")} /><input className="input" aria-label="New service, note" maxLength={120} value={x.note} onChange={put("note")} /></div>); })}
        <button type="button" className="link add" onClick={() => setExtra([...extra, { name: "", litres: "", note: "" }])}><Icon name="plus" size={14} />Add another service</button>
      </div>
      {loose > 0 && <div className="note between"><span>{num(loose)} L of this day are not split over services yet. What you enter comes out of them.</span><button type="button" className="link" onClick={() => setCleared(Math.max(0, was - wasSplit))}>Leave them out</button></div>}
      {on === today && <details className="more"><summary>Check the tanks with a dip, if you took one</summary>
        <div className="grid2">{tanks.map((x) => <label key={x.id} className="field">{x.name}<input className="input" inputMode="decimal" placeholder={`${num(x.litres)} by the records`} value={dips[x.id] ?? ""} onChange={(e) => setDips({ ...dips, [x.id]: e.target.value })} /></label>)}</div></details>}
      <div className="use-total"><span>Total for the day<b>{num(total)} L</b></span><span>Left in the tanks<b className={left < 0 ? "red" : left < refs.company.agoMinimum ? "yellow" : undefined}>{num(left)} L</b></span></div>
    </PopForm>
  );
}
/** The columns of the daily sheet. */
export function AgoServices() {
  const { refs, act } = useLive();
  const [first] = useState(refs.services), [list, set] = useState(() => first.map((s) => ({ ...s, key: s.id })));
  const shown = list.filter((s) => !s.hidden), hidden = list.filter((s) => s.hidden);
  const save = (next: typeof shown, off = hidden) => set([...next, ...off]);
  const swap = (n: number, by: number) => { const x = [...shown]; [x[n], x[n + by]] = [x[n + by], x[n]]; save(x); };
  return (
    <PopForm title="Services on the sheet" sub="One column each, in this order" submit="Save" run={async () => {
      if (list.some((s) => !s.name.trim())) return "Every service needs a name";
      return act("ago.services", { services: list.map((s) => ({ ...(s.id > 0 ? { id: s.id } : {}), name: s.name, hidden: s.hidden })) }, { done: "The sheet was updated", was: Object.fromEntries(first.flatMap((s) => [[`name:${s.id}`, s.name], [`hidden:${s.id}`, s.hidden]])) });
    }}>
      <div className="services">{shown.map((s, n) => <div key={s.key}>
        <button type="button" className="btn square" aria-label={`Move ${s.name} up`} disabled={!n} onClick={() => swap(n, -1)}><Icon name="up" size={14} /></button><button type="button" className="btn square" aria-label={`Move ${s.name} down`} disabled={n === shown.length - 1} onClick={() => swap(n, 1)}><Icon name="down" size={14} /></button>
        <input className="input" aria-label="Service name" maxLength={40} value={s.name} autoFocus={s.id < 0} onChange={(e) => save(shown.map((x) => (x === s ? { ...x, name: e.target.value } : x)))} />
        <button type="button" className="btn square" aria-label={`Take ${s.name || "this service"} off the sheet`} onClick={() => save(shown.filter((x) => x !== s), s.id > 0 ? [...hidden, { ...s, hidden: true }] : hidden)}><Icon name="close" size={14} /></button></div>)}
        <button type="button" className="link add" onClick={() => save([...shown, { id: -Date.now(), key: -Date.now(), name: "", hidden: false }])}><Icon name="plus" size={14} />Add a service</button></div>
      {hidden.length > 0 && <div><div className="s" style={{ marginBottom: 4 }}>Off the sheet. What was recorded for them is kept.</div>{hidden.map((s) => <div key={s.key} className="kv"><b>{s.name}</b><button type="button" className="link" onClick={() => save([...shown, { ...s, hidden: false }], hidden.filter((x) => x !== s))}>Put back</button></div>)}</div>}
    </PopForm>
  );
}
export function AgoQuery({ id }: { id: number }) {
  const { refs, act } = useLive();
  const d = refs.short.find((x) => x.id === id);
  const con = refs.contractors.find((c) => c.name === d?.supplier);
  const [f, set] = useState(() => (d ? {
    to: con?.contactName ? `${firstWord(con.contactName)}, ${d.supplier}` : d.supplier,
    message: `Hello ${firstWord(con?.contactName ?? "there")},\n\nYou billed ${num(d.litres)} L on ${dMonth(d.on)}. Our dip readings show the ${d.site} tanks rose by about ${num(d.litres - d.short)} L, which is ${num(d.short)} L less.\n\nPlease check your meter ticket and send a credit note or your own readings.\n\nThank you,\n${refs.user.name}`,
  } : { to: "", message: "" }));
  if (!d) return <Gone what="delivery" />;
  return (
    <PopForm title={`Query ${d.waybill ?? "delivery"}`} sub={`${num(d.short)} L short`} submit="Send query" run={() => act("ago.query", { id, ...f }, { done: "Query sent" })}>
      <Field label="To" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} />
      <label className="field">Message<textarea className="input" style={{ height: 236, padding: 10 }} value={f.message} onChange={(e) => set({ ...f, message: e.target.value })} /></label>
    </PopForm>
  );
}
