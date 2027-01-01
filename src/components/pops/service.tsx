"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Draft } from "../assist";
import { useLive, usePart } from "../live";
import { Icon } from "../icons";
import { Field, Pick, Seg, Suggest } from "../ui";
import { Gone, PopForm } from "./base";
import type { Currency } from "@/db/schema";
import { addDays, dMonth, dMonthYear, monthStart, parseDate } from "@/lib/dates";
import { addTaxes, rangeText } from "@/lib/bills";
import { hireCost } from "@/lib/hire";
import { firstWord, money, parseNumber, plural } from "@/lib/format";

const cents = (s: string) => { const n = parseNumber(s); return n === null ? null : Math.round(n * 100); };
const typed = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n / 100));
const date = (d: string | null | undefined) => (d ? dMonthYear(d) : "");
const MONEY: [string, string][] = [["NGN", "Naira"], ["USD", "US dollar"]];
type Ev = { target: { value: string } };
const Area = ({ label, value, onChange, height = 90, ...rest }: { label: string; value: string; onChange(e: Ev): void; height?: number; placeholder?: string; autoFocus?: boolean }) => <label className="field">{label}<textarea className="input" style={{ height, padding: 10 }} value={value} onChange={onChange} {...rest} /></label>;

export function EquipmentForm({ id }: { id?: number }) {
  const { act } = useLive(), view = usePart("equipment"), e = id ? view?.rows.find((x) => x.id === id) : undefined;
  if (id && !view) return null;
  if (id && !e) return <Gone what="equipment" />;
  return <EquipmentBody key={id} e={e} act={act} kinds={view?.rows.map((x) => x.category).filter(Boolean) ?? []} />;
}
function EquipmentBody({ e, act, kinds }: { e?: { id: number; code: string; name: string; serial: string; category: string; dayRate: number; standbyRate: number | null; currency: Currency; place: string; price: number | null; boughtOn: string | null; serviceDueOn: string | null; inspectDueOn: string | null; certificateOn: string | null; note: string | null }; act: ReturnType<typeof useLive>["act"]; kinds: string[] }) {
  const [f, set] = useState({ name: e?.name ?? "", serial: e?.serial ?? "", category: e?.category ?? "", dayRate: typed(e?.dayRate), standbyRate: typed(e?.standbyRate), currency: e?.currency ?? "USD", place: e?.place ?? "", price: typed(e?.price), boughtOn: date(e?.boughtOn), serviceDueOn: date(e?.serviceDueOn), inspectDueOn: date(e?.inspectDueOn), certificateOn: date(e?.certificateOn), note: e?.note ?? "" });
  const [was] = useState(e && { name: e.name, serial: e.serial, category: e.category, dayRate: e.dayRate, standbyRate: e.standbyRate, currency: e.currency, place: e.place, price: e.price, boughtOn: e.boughtOn, serviceDueOn: e.serviceDueOn, inspectDueOn: e.inspectDueOn, certificateOn: e.certificateOn, note: e.note });
  const on = (k: keyof typeof f) => (x: Ev) => set({ ...f, [k]: x.target.value });
  return (
    <PopForm title={e ? "Change equipment" : "Add equipment"} sub={e?.code} submit={e ? "Save" : "Add equipment"} run={async () => {
      const days: Record<string, string | null> = {};
      for (const [k, label] of [["boughtOn", "Bought on"], ["serviceDueOn", "Next service"], ["inspectDueOn", "Next inspection"], ["certificateOn", "Certificate until"]] as const) { days[k] = f[k] ? parseDate(f[k]) : null; if (f[k] && !days[k]) return `${label} is not a real date`; }
      const rate = cents(f.dayRate);
      if (rate === null) return "Day rate must be a number";
      for (const [k, label] of [["standbyRate", "Standby rate"], ["price", "What it cost"]] as const) if (f[k] && cents(f[k]) === null) return `${label} must be a number`;
      return act("equipment.save", { ...f, id: e?.id, dayRate: rate, standbyRate: cents(f.standbyRate), price: cents(f.price), ...days }, { done: e ? "Saved" : (r: { code: string }) => `${r.code} added`, was });
    }}>
      <div className="grid2"><Field label="Name" value={f.name} onChange={on("name")} placeholder="Crawler crane, 80 t" autoFocus /><Field label="Serial number" value={f.serial} onChange={on("serial")} /></div>
      <div className="grid2"><Suggest label="Kind" options={kinds} value={f.category} onChange={on("category")} placeholder="Lifting" /><Field label="Where it is kept" value={f.place} onChange={on("place")} placeholder="Base" /></div>
      <div className="grid3"><Pick label="Billed in" value={f.currency} onChange={on("currency")} options={MONEY} /><Field label="Day rate" value={f.dayRate} onChange={on("dayRate")} inputMode="decimal" /><Field label="Standby rate" value={f.standbyRate} onChange={on("standbyRate")} inputMode="decimal" placeholder="Same" /></div>
      <div className="grid2"><Field label="Certificate until" value={f.certificateOn} onChange={on("certificateOn")} placeholder="30 June 2027" /><Field label="Next inspection" value={f.inspectDueOn} onChange={on("inspectDueOn")} /></div>
      <div className="grid3"><Field label="Next service" value={f.serviceDueOn} onChange={on("serviceDueOn")} /><Field label="Bought on" value={f.boughtOn} onChange={on("boughtOn")} /><Field label="What it cost" value={f.price} onChange={on("price")} inputMode="decimal" /></div>
      <Field label="Note" value={f.note} onChange={on("note")} placeholder="Optional" />
    </PopForm>
  );
}
export function RetireEquipment({ id, back }: { id: number; back?: boolean }) {
  const { act } = useLive();
  return <PopForm title={back ? "Use it again" : "Take it out of use"} submit={back ? "Put it back in use" : "Take it out of use"} run={() => act("equipment.retire", { id, back: !!back }, { done: back ? "Back in use" : "Taken out of use" })}><p className="m">{back ? "It can go out on hire again." : "For equipment that is sold or scrapped. Its past hires stay, and you can put it back later."}</p></PopForm>;
}

type QLine = { text: string; equipmentId: number | null; days: string; dayRate: string; quantity: string };
export function QuoteForm({ id }: { id?: number }) {
  const view = usePart("quotes"), q = id ? view?.rows.find((x) => x.id === id) : undefined;
  if (id && !view) return null;
  if (id && !q) return <Gone what="quote" />;
  return <QuoteBody q={q} />;
}
function QuoteBody({ q }: { q?: { id: number; number: string; contractorId: number; title: string; currency: Currency; startOn: string; validUntil: string; note: string | null; taxes: { name: string; pct: number }[]; lines: { text: string; equipmentId: number | null; days: number; dayRate: number; quantity: number }[] } }) {
  const { refs, act } = useLive(), { contractors, equipment, today } = refs;
  const [f, set] = useState({ contractorId: q?.contractorId ?? contractors[0]?.id ?? 0, title: q?.title ?? "", currency: q?.currency ?? contractors[0]?.currency ?? "USD", startOn: date(q?.startOn ?? addDays(today, 7)), validUntil: date(q?.validUntil ?? addDays(today, 30)), note: q?.note ?? "", tax: q ? q.taxes.length > 0 : refs.company.taxes.length > 0 });
  const [lines, setLines] = useState<QLine[]>(q ? q.lines.map((l) => ({ text: l.text, equipmentId: l.equipmentId, days: String(l.days), dayRate: typed(l.dayRate), quantity: String(l.quantity) })) : [{ text: "", equipmentId: null, days: "30", dayRate: "", quantity: "1" }]);
  const on = (k: keyof typeof f) => (x: Ev) => set({ ...f, [k]: x.target.value }), put = (n: number, to: Partial<QLine>) => setLines(lines.map((l, m) => (m === n ? { ...l, ...to } : l)));
  const read = lines.map((l) => ({ text: l.text, equipmentId: l.equipmentId, days: parseNumber(l.days) ?? 0, dayRate: cents(l.dayRate) ?? 0, quantity: parseNumber(l.quantity) ?? 0 })), taxes = f.tax ? (q?.taxes.length ? q.taxes : refs.company.taxes) : [], sum = addTaxes(read.reduce((n, l) => n + l.days * l.dayRate * l.quantity, 0), taxes);
  return (
    <PopForm title={q ? `Quote ${q.number}` : "New quote"} width={640} submit={q ? "Save" : "Save quote"} run={async () => {
      if (!contractors.length) return "Add a client first";
      const a = parseDate(f.startOn), b = parseDate(f.validUntil);
      if (!a || !b) return `${a ? "Valid until" : "Starts on"} is not a real date`;
      if (lines.some((l) => cents(l.dayRate) === null)) return "Each line needs a day rate";
      return act("quote.save", { id: q?.id, contractorId: +f.contractorId, title: f.title, currency: f.currency, startOn: a, validUntil: b, note: f.note, taxes, lines: read }, { done: q ? "Saved" : (r: { number: string }) => `${r.number} saved` });
    }}>
      <div className="grid2"><Pick label="Client" value={f.contractorId} onChange={(x) => set({ ...f, contractorId: +x.target.value, currency: contractors.find((c) => c.id === +x.target.value)!.currency })} options={contractors.map((c) => [c.id, c.name])} /><Field label="What it is for" value={f.title} onChange={on("title")} placeholder="Crane for the Okun campaign" autoFocus /></div>
      <div className="grid3"><Pick label="Billed in" value={f.currency} onChange={on("currency")} options={MONEY} /><Field label="Starts on" value={f.startOn} onChange={on("startOn")} /><Field label="Valid until" value={f.validUntil} onChange={on("validUntil")} /></div>
      <div className="lines">
        {lines.map((l, n) => <div key={n} className="line-row">
          <div className="grid2">{equipment.length > 0 ? <Pick label={`Line ${n + 1}`} value={l.equipmentId ?? 0} onChange={(x) => { const g = equipment.find((e) => e.id === +x.target.value); put(n, g ? { equipmentId: g.id, text: g.name, dayRate: typed(g.dayRate), quantity: "1" } : { equipmentId: null }); }} options={[[0, "Something else"], ...equipment.map((g): [number, string] => [g.id, `${g.name}, ${g.code}`])]} /> : null}<Field label={equipment.length ? "On the quote" : `Line ${n + 1}`} value={l.text} onChange={(x) => put(n, { text: x.target.value })} placeholder="Mud tanks, 500 bbl" /></div>
          <div className="grid3"><Field label="Days" value={l.days} onChange={(x) => put(n, { days: x.target.value })} inputMode="numeric" /><Field label="Day rate" value={l.dayRate} onChange={(x) => put(n, { dayRate: x.target.value })} inputMode="decimal" /><Field label="How many" value={l.quantity} onChange={(x) => put(n, { quantity: x.target.value })} inputMode="numeric" readOnly={!!l.equipmentId} /></div>
          {lines.length > 1 && <button type="button" className="link" onClick={() => setLines(lines.filter((_, m) => m !== n))}>Remove this line</button>}
        </div>)}
        <button type="button" className="btn" onClick={() => setLines([...lines, { text: "", equipmentId: null, days: lines.at(-1)!.days, dayRate: "", quantity: "1" }])}><Icon name="plus" size={14} />Add a line</button>
      </div>
      {(refs.company.taxes.length > 0 || taxes.length > 0) && <label className="check"><input type="checkbox" checked={f.tax} onChange={(x) => set({ ...f, tax: x.target.checked })} />Add {(q?.taxes.length ? q.taxes : refs.company.taxes).map((t) => `${t.name} ${t.pct}%`).join(" and ")}</label>}
      <Field label="Note for the client" value={f.note} onChange={on("note")} placeholder="Optional" />
      <div className="note">Total: <b className="b">{money(sum.total, f.currency)}</b>{sum.taxes.length ? `, of which ${sum.taxes.map((t) => `${money(t.amount, f.currency)} ${t.name}`).join(" and ")}` : ""}</div>
    </PopForm>
  );
}
export function SendQuote({ id }: { id: number }) {
  const { refs, act } = useLive(), q = usePart("quotes")?.rows.find((x) => x.id === id), con = refs.contractors.find((c) => c.id === q?.contractorId);
  const [to, setTo] = useState<string | null>(null), [message, setMessage] = useState("");
  if (!q) return null;
  const at = to ?? con?.contactEmail ?? "";
  return (
    <PopForm title={`Send ${q.number}`} sub={`${q.client}, ${money(q.total, q.currency)}`} submit="Send quote" run={() => act("quote.send", { id, to: at, message }, { done: `${q.number} sent to ${q.client}` })}>
      <Field label="To" type="email" value={at} onChange={(x) => setTo(x.target.value)} placeholder="name@company.com" autoFocus={!at} />
      <Area label="Message" value={message} onChange={(x) => setMessage(x.target.value)} placeholder="Optional" />
      <div className="note">They read it from a link, and can accept or say no without an account.</div>
    </PopForm>
  );
}
export function QuoteToHire({ id }: { id: number }) {
  const { act } = useLive(), q = usePart("quotes")?.rows.find((x) => x.id === id), [on, set] = useState<string | null>(null);
  if (!q) return null;
  const typedOn = on ?? dMonthYear(q.startOn);
  return (
    <PopForm title="Put it on hire" sub={`${q.number}, ${q.client}`} submit="Make the hires" run={async () => { const d = parseDate(typedOn); return d ? act("quote.hire", { id, startOn: d }, { done: "On hire" }) : "The start is not a real date"; }}>
      <Field label="Starts on" value={typedOn} onChange={(x) => set(x.target.value)} autoFocus />
      <div className="note">{q.lines.map((l) => `${l.quantity > 1 ? `${l.quantity} x ` : ""}${l.text}, ${plural(l.days, "day")} at ${money(l.dayRate, q.currency)}`).join("; ")}</div>
    </PopForm>
  );
}

export function TicketForm({ id, to }: { id?: number; to?: string }) {
  const view = usePart("tickets"), t = id ? view?.rows.find((x) => x.id === id) : undefined;
  if (id && !view) return null;
  if (id && !t) return <Gone what="job ticket" />;
  return <TicketBody t={t} hire={to?.startsWith("rental:") ? +to.slice(7) : undefined} />;
}
function TicketBody({ t, hire }: { t?: { id: number; number: string; contractorId: number; rentalId: number | null; on: string; site: string; work: string; people: string[]; hours: number; hourRate: number; extra: number; currency: Currency }; hire?: number }) {
  const { refs, act } = useLive(), { contractors, rentals } = refs, h = rentals.find((r) => r.id === hire), c0 = contractors.find((c) => c.id === (t?.contractorId ?? h?.contractorId)) ?? contractors[0];
  const [f, set] = useState({ contractorId: c0?.id ?? 0, rentalId: t?.rentalId ?? h?.id ?? 0, on: date(t?.on ?? refs.today), site: t?.site ?? "", work: t?.work ?? "", people: t?.people.join(", ") ?? refs.user.name, hours: t ? String(t.hours) : "", hourRate: typed(t?.hourRate), extra: typed(t?.extra), currency: t?.currency ?? c0?.currency ?? "USD" });
  const on = (k: keyof typeof f) => (x: Ev) => set({ ...f, [k]: x.target.value }), hours = parseNumber(f.hours || "0"), rate = cents(f.hourRate || "0"), extra = cents(f.extra || "0");
  return (
    <PopForm title={t ? `Job ticket ${t.number}` : "New job ticket"} submit={t ? "Save" : "Save ticket"} run={async () => {
      if (!contractors.length) return "Add a client first";
      const d = parseDate(f.on);
      if (!d) return "The day is not a real date";
      if (hours === null || rate === null || extra === null) return "Hours and amounts must be numbers";
      return act("ticket.save", { id: t?.id, contractorId: +f.contractorId, rentalId: +f.rentalId || null, on: d, site: f.site, work: f.work, people: f.people.split(",").map((p) => p.trim()).filter(Boolean), hours, hourRate: rate, extra, currency: f.currency }, { done: t ? "Saved" : (r: { number: string }) => `${r.number} saved` });
    }}>
      <div className="grid2"><Pick label="Client" value={f.contractorId} onChange={(x) => set({ ...f, contractorId: +x.target.value, rentalId: 0, currency: contractors.find((c) => c.id === +x.target.value)!.currency })} options={contractors.map((c) => [c.id, c.name])} /><Pick label="Belongs to hire" value={f.rentalId} onChange={on("rentalId")} options={[[0, "None"], ...rentals.filter((r) => r.contractorId === +f.contractorId).map((r): [number, string] => [r.id, `${r.code}, ${r.shortName}`])]} /></div>
      <div className="grid2"><Field label="Day" value={f.on} onChange={on("on")} /><Field label="Where" value={f.site} onChange={on("site")} placeholder="Okun Alpha" /></div>
      <Area label="Work done" value={f.work} onChange={on("work")} autoFocus />
      <Field label="People, with commas between" value={f.people} onChange={on("people")} />
      <div className="grid3"><Field label="Hours" value={f.hours} onChange={on("hours")} inputMode="decimal" /><Field label="Rate per hour" value={f.hourRate} onChange={on("hourRate")} inputMode="decimal" /><Field label="Fixed amount" value={f.extra} onChange={on("extra")} inputMode="decimal" placeholder="Optional" /></div>
      <div className="note">{hours !== null && rate !== null && extra !== null ? <>Comes to <b className="b">{money(Math.round(hours * rate) + extra, f.currency)}</b>. It can be billed once the client has signed.</> : "Hours and amounts must be numbers"}</div>
    </PopForm>
  );
}
/** A box to sign in with a finger, a pen or the mouse. */
function Pad({ onInk }: { onInk(image: string): void }) {
  const ref = useRef<HTMLCanvasElement>(null), down = useRef(false), [ink, setInk] = useState(false);
  useEffect(() => { const c = ref.current!, k = Math.min(2, devicePixelRatio || 1); c.width = c.clientWidth * k; c.height = c.clientHeight * k; const g = c.getContext("2d")!; g.scale(k, k); g.lineWidth = 2; g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = "#0c2437"; }, []);
  const at = (e: React.PointerEvent) => { const b = ref.current!.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top] as const; }, pen = () => ref.current!.getContext("2d")!;
  return (
    <div className="field"><span>Signature</span>
      <div className="pad"><canvas ref={ref} aria-label="Sign here" onPointerDown={(e) => { ref.current!.setPointerCapture(e.pointerId); down.current = true; const [x, y] = at(e); pen().beginPath(); pen().moveTo(x, y); pen().lineTo(x + .1, y); pen().stroke(); setInk(true); }} onPointerMove={(e) => { if (!down.current) return; const [x, y] = at(e); pen().lineTo(x, y); pen().stroke(); }} onPointerUp={() => { down.current = false; onInk(ref.current!.toDataURL("image/png")); }} />
        {ink ? <button type="button" className="link" onClick={() => { const c = ref.current!; pen().clearRect(0, 0, c.width, c.height); setInk(false); onInk(""); }}>Clear</button> : <span className="m" aria-hidden="true">Sign here</span>}</div>
    </div>
  );
}
export function SignTicket({ id }: { id: number }) {
  const { refs, act } = useLive(), t = usePart("tickets")?.rows.find((x) => x.id === id), con = refs.contractors.find((c) => c.id === t?.contractorId);
  const [f, set] = useState({ name: "", role: "", image: "", sendTo: "", place: "" }), [finding, setFinding] = useState(false);
  if (!t) return null;
  const on = (k: keyof typeof f) => (x: Ev) => set((v) => ({ ...v, [k]: x.target.value }));
  return (
    <PopForm title={`Sign ${t.number}`} sub={`${t.client}, ${dMonth(t.on)}`} submit="Sign" run={async () => (f.image ? act("ticket.sign", { id, ...f }, { done: `${t.number} is signed` }) : "Sign in the box first")}>
      <div className="said"><b>{t.work}</b><span className="s">{[t.people.join(", "), plural(t.hours, "hour"), t.amount ? money(t.amount, t.currency) : ""].filter(Boolean).join(". ")}</span></div>
      <div className="grid2"><Field label="Name of who signs" value={f.name} onChange={on("name")} autoFocus /><Field label="Their role" value={f.role} onChange={on("role")} placeholder="Site lead" /></div>
      <Pad onInk={(image) => set((v) => ({ ...v, image }))} />
      <Field label="Send them a copy" type="email" value={f.sendTo} onChange={on("sendTo")} placeholder={con?.contactEmail ?? "Optional email address"} />
      <label className="check"><input type="checkbox" checked={!!f.place} disabled={finding} onChange={(e) => { if (!e.target.checked) return set((v) => ({ ...v, place: "" })); setFinding(true); navigator.geolocation?.getCurrentPosition((p) => { setFinding(false); set((v) => ({ ...v, place: `${p.coords.latitude.toFixed(4)}, ${p.coords.longitude.toFixed(4)}` })); }, () => setFinding(false), { timeout: 10000 }); }} />{finding ? "Finding the place" : f.place ? `Signed at ${f.place}` : "Add the place. Your device asks first"}</label>
      <div className="note">After this, the ticket is locked. A correction makes a new version that has to be signed again.</div>
    </PopForm>
  );
}
export function CorrectTicket({ id }: { id: number }) {
  const { act } = useLive();
  return <PopForm title="Correct this ticket" submit="Start the correction" run={() => act("ticket.correct", { id }, { done: "The new version is a draft" })}><p className="m">The signed one stays as it is. You change a copy, and the client signs that one.</p></PopForm>;
}
export function DropTicket({ id }: { id: number }) {
  const { act } = useLive();
  return <PopForm title="Remove this draft" submit="Remove" cancel="Keep it" run={() => act("ticket.drop", { id }, { done: "Draft removed" })}><p className="m">It was never signed, so nothing is lost that someone agreed to.</p></PopForm>;
}

/** Everything of one client that is on no invoice yet. */
export function MakeInvoice({ id }: { id?: number }) {
  const { refs, act } = useLive(), { unbilled, contractors, today } = refs, router = useRouter(), have = [...new Set(unbilled.map((u) => u.contractorId))];
  const [who, setWho] = useState(id && have.includes(id) ? id : have[0] ?? id ?? contractors[0]?.id ?? 0), monthEnd = addDays(monthStart(today), -1);
  const [to, setTo] = useState(dMonthYear(today)), [off, setOff] = useState<string[]>([]), [tax, setTax] = useState(true), [more, setMore] = useState<{ text: string; amount: string }[]>([]), [note, setNote] = useState("");
  const con = contractors.find((c) => c.id === who), last = parseDate(to);
  // Days are cut off at the chosen day, and priced again the way the server does it.
  const rows = unbilled.filter((u) => u.contractorId === who && (!last || u.from <= last)).map((u) => {
    if (!u.terms || !last || u.to <= last) return u;
    const d = hireCost(u.terms!, today, u.from, last);
    return { ...u, to: last, sub: `${u.sub.split(",")[0]}, ${rangeText({ from: u.from, to: last })}`, amount: d.cost };
  });
  const on = rows.filter((u) => !off.includes(u.key)), extra = more.map((m) => ({ text: m.text, amount: cents(m.amount) })), taxes = tax ? refs.company.taxes : [], sum = addTaxes(on.reduce((n, u) => n + u.amount, 0) + extra.reduce((n, m) => n + (m.amount ?? 0), 0), taxes);
  if (!con) return <Gone what="client" />;
  return (
    <PopForm title="New invoice" width={560} submit="Make a draft" run={async () => {
      if (!last) return "The last day is not a real date";
      if (extra.some((m) => m.amount === null || !m.text.trim())) return "Each extra line needs a text and an amount";
      const out = await act<{ id: number }>("invoice.make", { contractorId: who, to: last, rentalIds: on.flatMap((u) => (u.rentalId ? [u.rentalId] : [])), ticketIds: on.flatMap((u) => (u.ticketId ? [u.ticketId] : [])), others: extra, taxes, note }, { done: "Draft made. Check it, then send it." });
      if (out.ok && out.result?.id) router.push(`/bills/${out.result.id}`);
      return out;
    }}>
      <div className="grid2"><Pick label="Client" value={who} onChange={(x) => { setWho(+x.target.value); setOff([]); }} options={contractors.map((c) => [c.id, `${c.name}${have.includes(c.id) ? "" : " (all billed)"}`])} /><Field label="Bill up to" value={to} onChange={(x) => setTo(x.target.value)} /></div>
      {to !== dMonthYear(monthEnd) && <button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => setTo(dMonthYear(monthEnd))}>Up to the end of last month</button>}
      {rows.length ? <div className="bill-rows">{rows.map((u) => <label key={u.key} className="bill-row"><input type="checkbox" checked={!off.includes(u.key)} onChange={(x) => setOff(x.target.checked ? off.filter((k) => k !== u.key) : [...off, u.key])} /><span className="grow min0"><b className="clip">{u.title}</b><span className="s clip">{u.sub}</span></span><b>{money(u.amount, u.currency)}</b></label>)}</div> : <p className="m">There is nothing to bill for {con.name} up to this day.</p>}
      {more.map((m, n) => <div key={n} className="grid2"><Field label="Extra line" value={m.text} onChange={(x) => setMore(more.map((y, k) => (k === n ? { ...y, text: x.target.value } : y)))} placeholder="Mobilisation" /><Field label="Amount" value={m.amount} onChange={(x) => setMore(more.map((y, k) => (k === n ? { ...y, amount: x.target.value } : y)))} inputMode="decimal" /></div>)}
      <button type="button" className="link" style={{ justifySelf: "start" }} onClick={() => setMore([...more, { text: "", amount: "" }])}>Add another line</button>
      {refs.company.taxes.length > 0 && <label className="check"><input type="checkbox" checked={tax} onChange={(x) => setTax(x.target.checked)} />Add {refs.company.taxes.map((t) => `${t.name} ${t.pct}%`).join(" and ")}</label>}
      <Field label="Note on the invoice" value={note} onChange={(x) => setNote(x.target.value)} placeholder="Optional" />
      <div className="note">Total: <b className="b">{money(sum.total, con.currency)}</b>{sum.taxes.length ? `, with ${sum.taxes.map((t) => `${money(t.amount, con.currency)} ${t.name}`).join(" and ")}` : ""}. Nothing is sent yet.</div>
    </PopForm>
  );
}
export function SendInvoice({ id }: { id: number }) {
  const { refs, act } = useLive(), v = usePart("bill", { id: String(id) });
  const [f, set] = useState<{ to?: string; due?: string; message: string }>({ message: "" });
  if (!v) return null;
  const con = refs.contractors.find((c) => c.id === v.c.id), to = f.to ?? con?.contactEmail ?? "", due = f.due ?? dMonthYear(v.b.dueOn > refs.today ? v.b.dueOn : addDays(refs.today, refs.company.payDays));
  return (
    <PopForm title="Send this invoice" sub={`${v.c.name}, ${money(v.b.amount, v.c.currency)}`} submit="Send invoice" run={async () => { const d = parseDate(due); return d ? act("invoice.send", { id, to, dueOn: d, message: f.message }, { done: (r: { number: string; shared: boolean }) => `${r.number} sent${r.shared ? ", and in their account" : ""}` }) : "The due date is not a real date"; }}>
      <div className="grid2"><Field label="To" type="email" value={to} onChange={(x) => set({ ...f, to: x.target.value })} placeholder="Leave empty to send it yourself" /><Field label="Due on" value={due} onChange={(x) => set({ ...f, due: x.target.value })} /></div>
      <Area label="Message" value={f.message} onChange={(x) => set({ ...f, message: x.target.value })} placeholder="Optional" />
      <div className="note">It gets its number now and cannot change after this. The PDF goes with the email.</div>
    </PopForm>
  );
}
export function VoidInvoice({ id, draft }: { id: number; draft?: boolean }) {
  const { act } = useLive(), [reason, set] = useState("");
  return <PopForm title={draft ? "Throw this draft away" : "Cancel this invoice"} submit={draft ? "Throw away" : "Cancel the invoice"} cancel="Keep it" run={() => act("invoice.void", { id, reason }, { done: draft ? "Draft thrown away" : "Invoice cancelled" })}><p className="m">{draft ? "Its days and tickets can be billed again." : "It stays in the records as cancelled. Its days and tickets can be billed again."}</p>{!draft && <Field label="Why" value={reason} onChange={(x) => set(x.target.value)} autoFocus />}</PopForm>;
}
export function Promise_({ id }: { id: number }) {
  const { refs, act } = useLive(), [on, set] = useState(dMonthYear(addDays(refs.today, 7)));
  return <PopForm title="They promised to pay" submit="Save" run={async () => { const d = parseDate(on); return d ? act("invoice.promise", { id, on: d }, { done: "Written down" }) : "That is not a real date"; }}><Field label="Pays on" value={on} onChange={(x) => set(x.target.value)} autoFocus /></PopForm>;
}
export function Chase({ id }: { id: number }) {
  const { refs, act } = useLive(), i = refs.invoices.find((x) => x.id === id), con = refs.contractors.find((c) => c.id === i?.contractorId);
  const [tone, setTone] = useState("kind"), text = (t: string) => {
    if (!i || !con) return "";
    const late = i.dueOn < refs.today, hi = `Hello ${firstWord(con.contactName ?? "there")},\n\n`, what = `${i.number ?? i.period}, ${money(i.balance, i.currency)}`;
    return hi + (t === "kind" ? `A short reminder about invoice ${what}. It ${late ? "was" : "is"} due on ${dMonth(i.dueOn)}.\n\nIf it is already on its way, please ignore this. Otherwise, could you tell us when to expect it?` : `Invoice ${what} was due on ${dMonth(i.dueOn)} and is still unpaid.\n\nPlease pay it this week, or tell us today what is holding it up.`) + `\n\nThank you,\n${refs.user.name}\n${refs.company.name}`;
  };
  const [f, set] = useState({ to: con?.contactEmail ?? "", message: text("kind") });
  if (!i || !con) return <Gone what="invoice" />;
  return (
    <PopForm title="Payment reminder" sub={`${con.name}, ${i.number ?? i.period}`} submit="Send reminder" run={() => act("invoice.chase", { id, ...f }, { done: `Reminder sent to ${con.name}` })}>
      <Seg label="Tone" value={tone} onPick={(t) => { setTone(t); set({ ...f, message: text(t) }); }} items={[["kind", "Friendly"], ["firm", "Firm"]]} />
      <Field label="To" type="email" value={f.to} onChange={(x) => set({ ...f, to: x.target.value })} placeholder="name@company.com" />
      <Area label="Message" value={f.message} onChange={(x) => set({ ...f, message: x.target.value })} height={200} />
      <Draft kind="chase" id={id} firm={tone === "firm"} had={f.message} onText={(message) => set((x) => ({ ...x, message }))} />
    </PopForm>
  );
}
