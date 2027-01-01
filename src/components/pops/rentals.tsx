"use client";
import { useState } from "react";
import { Draft } from "../assist";
import { useLive } from "../live";
import { closePop, Field, openPop, Pick } from "../ui";
import { Gone, PopForm } from "./base";
import { addDays, dMonth, dMonthYear, parseDate } from "@/lib/dates";
import { convert, firstWord, money, parseNumber, plural } from "@/lib/format";
import { costUntil, dayOf, hireCost, mark, ratesNow, withRate, type Terms } from "@/lib/hire";
import { OPEN_END } from "@/lib/steps";
import { words } from "@/lib/sides";

const other = (c: "USD" | "NGN") => (c === "USD" ? "NGN" : "USD") as "USD" | "NGN";
const cents = (s: string) => { const n = parseNumber(s); return n === null ? null : Math.round(n * 100); };
const typed = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n / 100));
/** One hire from what every page already has. */
function useHire(id: number) {
  const { refs, act } = useLive(), r = refs.rentals.find((x) => x.id === id), con = refs.contractors.find((c) => c.id === r?.contractorId);
  return { refs, act, r, con };
}
/** On a hire both sides agreed on, a change is a question to the other side first. */
const Ask = ({ who }: { who: string }) => <div className="note">{who} has to agree first. Until then nothing changes.</div>;

export function AddRental({ id, to }: { id?: number; to?: string }) {
  const { refs, act } = useLive();
  const { contractors, today, company, sites, user, side, equipment, budgets, requests } = refs, w = words(side);
  const fields = sites.filter((s) => s.kind === "field"), ask = to === "request" ? requests.find((q) => q.id === id) : undefined, gear = to === "equipment" ? equipment.find((e) => e.id === id) : undefined;
  const first = contractors[0];
  const [f, set] = useState({
    what: "item", name: ask?.title ?? gear?.name ?? "", contractorId: first?.id ?? 0, serial: gear?.serial ?? "", waybill: "", startOn: dMonthYear(ask && ask.neededOn > today ? ask.neededOn : today), endOn: dMonthYear(addDays(ask && ask.neededOn > today ? ask.neededOn : today, (ask?.days ?? 30) - 1)),
    currency: gear?.currency ?? first?.currency ?? company.currencies[0], dayRate: typed(gear?.dayRate), standbyRate: typed(gear?.standbyRate), siteId: ask?.siteId ?? user.siteId ?? fields[0]?.id ?? sites[0]?.id, equipmentId: gear?.id ?? 0, budgetId: ask?.budgetId ?? 0,
  });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const [a, b, rate, standby] = [parseDate(f.startOn), parseDate(f.endOn), cents(f.dayRate), cents(f.standbyRate)];
  const all = a && b && rate ? costUntil({ startOn: a, endOn: b, returnedOn: null, dayRate: rate, countLast: contractors.find((c) => c.id === +f.contractorId)?.countLast ?? company.countLast }, b) : null;
  return (
    <PopForm title={ask ? `Hire for ${ask.number}` : "Add hire"} submit="Add hire" run={async () => {
      if (!contractors.length) return `Add a ${w.party.toLowerCase()} first`;
      if (!a || !b) return `${a ? "Planned off-hire" : "On hire from"} is not a real date`;
      if (rate === null) return "Day rate must be a number";
      if (f.standbyRate && standby === null) return "Standby rate must be a number";
      return act("rental.add", { ...f, contractorId: +f.contractorId, siteId: f.siteId ? +f.siteId : undefined, equipmentId: +f.equipmentId || undefined, budgetId: +f.budgetId || undefined, requestId: ask?.id, startOn: a, endOn: b, dayRate: rate, standbyRate: standby }, { done: (r: { code: string }) => `${r.code} added` });
    }}>
      {side === "out" && equipment.length > 0 && <Pick label="From your equipment" value={f.equipmentId} onChange={(e) => { const g = equipment.find((x) => x.id === +e.target.value); set(g ? { ...f, what: "item", equipmentId: g.id, name: g.name, serial: g.serial, dayRate: typed(g.dayRate), standbyRate: typed(g.standbyRate), currency: g.currency } : { ...f, equipmentId: 0 }); }} options={[[0, "Something else"], ...equipment.map((g): [number, string] => [g.id, `${g.name}, ${g.code}${g.out ? " (out)" : ""}`])]} />}
      <div className="grid2"><Field label="What is hired" value={f.name} onChange={on("name")} placeholder="Forklift, 10 t" autoFocus />
        <Pick label={w.party} value={f.contractorId} onChange={(e) => set({ ...f, contractorId: +e.target.value, currency: contractors.find((c) => c.id === +e.target.value)!.currency })} options={contractors.map((c) => [c.id, c.name])} /></div>
      <div className="grid2"><Pick label="Kind" value={f.what} onChange={on("what")} options={[["item", "An item"], ["service", "A service or crew"]]} /><Field label={f.what === "item" ? "Serial number" : "Serial number, if any"} value={f.serial} onChange={on("serial")} /></div>
      <div className="grid2"><Field label="On hire from" value={f.startOn} onChange={on("startOn")} /><Field label="Planned off-hire" value={f.endOn} onChange={on("endOn")} /></div>
      <div className="grid3"><Pick label="Billed in" value={f.currency} onChange={on("currency")} options={[["NGN", "Naira"], ["USD", "US dollar"]]} /><Field label="Day rate" value={f.dayRate} onChange={on("dayRate")} inputMode="decimal" /><Field label="Standby rate" value={f.standbyRate} onChange={on("standbyRate")} inputMode="decimal" placeholder="Same as day rate" /></div>
      <div className="grid2"><Field label="Waybill number" value={f.waybill} onChange={on("waybill")} placeholder="Optional" />
        {side === "in" && (sites.length > 1 ? <Pick label="Site" value={f.siteId} onChange={on("siteId")} options={sites.map((s) => [s.id, s.name])} /> : budgets.length > 0 && <Pick label="Budget" value={f.budgetId} onChange={on("budgetId")} options={[[0, "None"], ...budgets.map((b): [number, string] => [b.id, b.name])]} />)}</div>
      {side === "in" && sites.length > 1 && budgets.length > 0 && <Pick label="Budget" value={f.budgetId} onChange={on("budgetId")} options={[[0, "None"], ...budgets.map((b): [number, string] => [b.id, b.name])]} />}
      <div className="note">{all ? <>{plural(all.days, "day")}: <b className="b">{money(all.cost, f.currency)}</b>, about {money(Math.round(convert(all.cost, f.currency, other(f.currency), company.fxRate) / 100) * 100, other(f.currency))}</> : "The planned cost shows here once the dates and rate are in"}</div>
    </PopForm>
  );
}

export function EditHire({ id }: { id: number }) {
  const { refs, act, r } = useHire(id);
  const [was] = useState(r && { name: r.name, serial: r.serial, waybill: r.waybill, siteId: r.siteId, budgetId: r.budgetId, note: r.note, buyPrice: r.buyPrice });
  const [f, set] = useState({ name: r?.name ?? "", serial: r?.serial ?? "", waybill: r?.waybill ?? "", siteId: r?.siteId ?? 0, budgetId: r?.budgetId ?? 0, note: r?.note ?? "", buyPrice: typed(r?.buyPrice) });
  if (!r) return <Gone what="hire" />;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title="Change details" sub={`${r.name}, ${r.code}`} submit="Save" run={async () => {
      if (f.buyPrice && cents(f.buyPrice) === null) return "The price must be a number";
      return act("rental.edit", { id, name: f.name, serial: f.serial, waybill: f.waybill, siteId: +f.siteId || null, budgetId: +f.budgetId || null, note: f.note, buyPrice: cents(f.buyPrice) }, { done: "Details saved", was });
    }}>
      <div className="grid2"><Field label="What is hired" value={f.name} onChange={on("name")} autoFocus /><Field label="Serial number" value={f.serial} onChange={on("serial")} /></div>
      <div className="grid2"><Field label="Waybill number" value={f.waybill} onChange={on("waybill")} />{refs.side === "in" ? <Pick label="Site" value={f.siteId} onChange={on("siteId")} options={refs.sites.map((s) => [s.id, s.name])} /> : <span />}</div>
      {refs.side === "in" && <div className="grid2"><Pick label="Budget" value={f.budgetId} onChange={on("budgetId")} options={[[0, "None"], ...refs.budgets.map((b): [number, string] => [b.id, b.name])]} /><Field label={`Price to buy one, ${r.currency === "USD" ? "$" : "₦"}`} value={f.buyPrice} onChange={on("buyPrice")} inputMode="decimal" placeholder="To compare with hiring" /></div>}
      <label className="field">Private note<textarea className="input" style={{ height: 80, padding: 10 }} value={f.note} onChange={on("note")} placeholder="Only your company sees this" /></label>
    </PopForm>
  );
}

export function OffHire({ id }: { id: number }) {
  const { refs, act, r, con } = useHire(id), ours = refs.side === "in";
  const late = refs.rentals.filter((x) => x.endOn < refs.today && !x.returnedOn);
  const [start] = useState(() => {
    if (!r || !con) return { to: "", message: "", on: "" };
    const what = r.name.split(",")[0].toLowerCase(), site = refs.sites.find((s) => s.id === r.siteId)?.name, past = r.endOn < refs.today, hi = `Hello ${firstWord(con.contactName ?? "there")},\n\n`, bye = `\n\nThank you,\n${refs.user.name}\n${refs.company.name}`, serial = r.serial ? ` (${r.serial})` : "";
    return {
      on: dMonthYear(past ? refs.today : r.endOn), to: con.contactName ? `${con.contactName}, ${con.name}` : con.name,
      message: hi + (ours ? `We ${past ? "have finished" : "are finishing"} with the ${what}${site ? ` at ${site}` : ""}${serial}, on hire under ${r.code} since ${dMonth(r.startOn)}. The planned off-hire date ${past ? "was" : "is"} ${dMonth(r.endOn)}.\n\nPlease stop the hire ${past ? "today" : "on that date"} and confirm the collection date. If you need us to backload it, we will book space on the next vessel.`
        : `The ${what}${serial} has been on hire under ${r.code} since ${dMonth(r.startOn)}. The planned off-hire date ${past ? "was" : "is"} ${dMonth(r.endOn)}.\n\nPlease tell us which day is the last, or if you want to keep it longer.`) + bye,
    };
  });
  const [f, set] = useState(start);
  if (!r || !con) return <Gone what="hire" />;
  const n = late.indexOf(r), next = n >= 0 ? late.slice(n + 1).find((x) => !x.asked) : undefined, last = parseDate(f.on);
  return (
    <PopForm key={id} title={ours ? "Request off-hire" : words("out").ask} sub={`${r.name}.${n >= 0 && late.length > 1 ? ` ${n + 1} of ${late.length}` : ""}`} submit="Send" stay run={async () => {
      if (r.shared && !last) return "The last day is not a real date";
      const out = await act("rental.offhire", { id, to: f.to, message: f.message, on: r.shared ? last : undefined }, { quiet: true });
      if (!out.ok) return out;
      if (next) openPop("off-hire", { id: next.id }); else closePop();
    }}>
      {r.shared ? <div className="grid2"><Field label="Last day to be charged" value={f.on} onChange={(e) => set({ ...f, on: e.target.value })} /><Field label="Goes to" value={r.shared} readOnly tabIndex={-1} className="input fixed" /></div> : <Field label="To" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} />}
      <label className="field">Message<textarea className="input" style={{ height: 220, padding: 10 }} value={f.message} onChange={(e) => set({ ...f, message: e.target.value })} /></label>
      <Draft kind="off-hire" id={id} had={f.message} onText={(message) => set((x) => ({ ...x, message }))} />
      {r.shared ? <div className="note">The hire ends once {r.shared} agrees with the day. They are reminded after 24 hours.</div> : !con.contactEmail && <div className="note yellow">There is no email address for {con.name}, so this is only written down. Add one on their page.</div>}
    </PopForm>
  );
}

export function ExtendHire({ id }: { id: number }) {
  const { refs, act, r } = useHire(id);
  const [f, set] = useState({ endOn: r ? dMonthYear(addDays(r.endOn > refs.today ? r.endOn : refs.today, 7)) : "", reason: "" }), [was] = useState(r?.endOn);
  if (!r) return <Gone what="hire" />;
  const end = parseDate(f.endOn), more = end ? costUntil(r, end).cost - costUntil(r, r.endOn).cost : 0, days = end ? costUntil(r, end).days - costUntil(r, r.endOn).days : 0;
  return (
    <PopForm title="Extend hire" sub={`${r.name}, ${r.code}`} submit={r.shared ? "Ask them" : "Save new date"} run={async () => (end ? act("rental.extend", { id, endOn: end, reason: f.reason }, { done: r.shared ? `Sent to ${r.shared}` : `Off-hire is now ${dMonth(end)}`, was: { endOn: was } }) : "The new off-hire is not a real date")}>
      <div className="grid2"><Field label="Planned off-hire now" value={dMonthYear(r.endOn)} readOnly tabIndex={-1} style={{ background: "#f7fafc" }} /><Field label="New off-hire" value={f.endOn} onChange={(e) => set({ ...f, endOn: e.target.value })} autoFocus /></div>
      <Field label="Reason" value={f.reason} onChange={(e) => set({ ...f, reason: e.target.value })} placeholder={r.shared ? `Optional, ${r.shared} sees it` : "Optional, kept in the activity log"} />
      <div className="note">{!end ? "Write the date as 7 January 2027" : days === 0 ? "This is the date it already has" : <>{plural(Math.abs(days), "day")} {days > 0 ? "more" : "fewer"}: <b className="b">{money(Math.abs(more), r.currency)}</b> {days > 0 ? "added to" : "off"} the planned cost</>}</div>
      {r.shared && <Ask who={r.shared} />}
    </PopForm>
  );
}

export function MarkReturned({ id }: { id: number }) {
  const { refs, act, r } = useHire(id);
  const [on, setOn] = useState(dMonthYear(refs.today));
  if (!r) return <Gone what="hire" />;
  const d = parseDate(on), all = d ? costUntil(r, d) : null;
  return (
    <PopForm title="Mark as returned" sub={`${r.name}, ${r.code}`} submit={r.shared ? "Ask them to agree" : "Mark as returned"} run={async () => (d ? act("rental.returned", { id, on: d }, { done: r.shared ? `Sent to ${r.shared}` : `${r.shortName} returned` }) : "The last day on hire is not a real date")}>
      <Field label="Last day on hire" value={on} onChange={(e) => setOn(e.target.value)} autoFocus />
      <div className="note">{all && all.days > 0 ? <>{plural(all.days, "day")}: <b className="b">{money(all.cost, r.currency)}</b> in total. Charging stops on this day.</> : "Write the date as 28 December 2026"}</div>
      {r.shared && <Ask who={r.shared} />}
    </PopForm>
  );
}

/** Standby, breakdown, or working again. */
export function DayTypes({ id }: { id: number }) {
  const { refs, act, r } = useHire(id);
  const now = r ? dayOf(r, refs.today).type : "working";
  const [f, set] = useState({ type: now === "working" ? "standby" : "working", from: dMonthYear(refs.today), to: "", on: true, reason: "" });
  if (!r) return <Gone what="hire" />;
  const from = parseDate(f.from), to = f.on ? OPEN_END : parseDate(f.to), cost = (t: Terms) => hireCost(t, refs.today).cost, after = from && to && to >= from ? cost({ ...r, marks: mark(r.marks, from, to, f.type as "standby") }) - cost(r) : null;
  return (
    <PopForm title="Standby or breakdown" sub={`${r.name}, ${r.code}`} submit={r.shared ? "Ask them" : "Save"} run={async () => {
      if (!from) return "The first day is not a real date";
      if (!to) return "The last day is not a real date";
      return act("rental.days", { id, type: f.type, from, to: f.on ? null : to, reason: f.reason }, { done: r.shared ? `Sent to ${r.shared}` : "Days saved" });
    }}>
      <Pick label="These days it was" value={f.type} onChange={(e) => set({ ...f, type: e.target.value })} options={[["standby", `On standby, ${money(ratesNow(r, refs.today).standbyRate ?? ratesNow(r, refs.today).dayRate, r.currency)} a day`], ["breakdown", r.breakdownPct ? `Broken down, ${r.breakdownPct}% of the day rate` : "Broken down, not charged"], ["working", "Working, at the day rate"]]} />
      <div className="grid2"><Field label="First day" value={f.from} onChange={(e) => set({ ...f, from: e.target.value })} /><Field label="Last day" value={f.on ? "Still going on" : f.to} readOnly={f.on} onChange={(e) => set({ ...f, to: e.target.value })} placeholder="28 December 2026" /></div>
      <label className="check"><input type="checkbox" checked={f.on} onChange={(e) => set({ ...f, on: e.target.checked, to: dMonthYear(refs.today) })} />It is still going on</label>
      <Field label="Reason" value={f.reason} onChange={(e) => set({ ...f, reason: e.target.value })} placeholder={r.shared ? `Optional, ${r.shared} sees it` : "Optional"} />
      <div className="note">{after === null ? "Write the date as 28 December 2026" : after === 0 ? "The cost so far stays the same" : <><b className="b">{money(Math.abs(after), r.currency)}</b> {after < 0 ? "less" : "more"} up to today</>}</div>
      {r.shared && <Ask who={r.shared} />}
    </PopForm>
  );
}

export function NewRate({ id }: { id: number }) {
  const { refs, act, r } = useHire(id), now = r ? ratesNow(r, refs.today) : null;
  const [f, set] = useState({ from: dMonthYear(refs.today), dayRate: typed(now?.dayRate), standbyRate: typed(now?.standbyRate), reason: "" });
  if (!r) return <Gone what="hire" />;
  const from = parseDate(f.from), rate = cents(f.dayRate), standby = cents(f.standbyRate), diff = from && rate ? costUntil({ ...r, rates: withRate(r.rates, { from, dayRate: rate, standbyRate: standby }) }, r.endOn).cost - costUntil(r, r.endOn).cost : null;
  return (
    <PopForm title="New rate" sub={`${r.name}, ${r.code}`} submit={r.shared ? "Ask them" : "Save rate"} run={async () => {
      if (!from) return "The first day is not a real date";
      if (rate === null) return "Day rate must be a number";
      if (f.standbyRate && standby === null) return "Standby rate must be a number";
      return act("rental.rate", { id, from, dayRate: rate, standbyRate: standby, reason: f.reason }, { done: r.shared ? `Sent to ${r.shared}` : "Rate saved" });
    }}>
      <Field label="From this day on" value={f.from} onChange={(e) => set({ ...f, from: e.target.value })} />
      <div className="grid2"><Field label="Day rate" value={f.dayRate} onChange={(e) => set({ ...f, dayRate: e.target.value })} inputMode="decimal" autoFocus /><Field label="Standby rate" value={f.standbyRate} onChange={(e) => set({ ...f, standbyRate: e.target.value })} inputMode="decimal" placeholder="Same as day rate" /></div>
      <Field label="Reason" value={f.reason} onChange={(e) => set({ ...f, reason: e.target.value })} placeholder="Optional" />
      <div className="note">Days before keep their old rate.{diff ? <> <b className="b">{money(Math.abs(diff), r.currency)}</b> {diff > 0 ? "more" : "less"} up to the planned off-hire.</> : null}</div>
      {r.shared && <Ask who={r.shared} />}
    </PopForm>
  );
}

export function CancelHire({ id }: { id: number }) {
  const { act, r } = useHire(id);
  const [reason, setReason] = useState("");
  if (!r) return <Gone what="hire" />;
  return (
    <PopForm title="Cancel this hire" sub={`${r.name}, ${r.code}`} submit="Cancel the hire" cancel="Keep it" run={async () => act("rental.cancel", { id, reason }, { done: `${r.shortName} cancelled` })}>
      <p className="m">It has not started yet, so it costs nothing. It stays in the list as cancelled.</p>
      <Field label="Why" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
    </PopForm>
  );
}
