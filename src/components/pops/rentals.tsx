"use client";
import { useState } from "react";
import { useLive } from "../live";
import { closePop, Field, openPop, Pick } from "../ui";
import { Gone, PopForm } from "./base";
import { addDays, dMonth, dMonthYear, parseDate } from "@/lib/dates";
import { convert, firstWord, money, parseNumber, plural } from "@/lib/format";
import { daysOnHire } from "@/lib/calc";

const other = (c: "USD" | "NGN") => (c === "USD" ? "NGN" : "USD") as "USD" | "NGN";
export function AddRental() {
  const { refs, act } = useLive();
  const { contractors, today, company, sites, user } = refs;
  const fields = sites.filter((s) => s.kind === "field");
  const [f, set] = useState({ name: "", contractorId: contractors[0]?.id ?? 0, serial: "", waybill: "", startOn: dMonthYear(today), endOn: dMonthYear(addDays(today, 29)), currency: contractors[0]?.currency ?? company.currencies[0], dayRate: "", siteId: user.siteId ?? fields[0]?.id ?? sites[0]?.id });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const [a, b, rate] = [parseDate(f.startOn), parseDate(f.endOn), parseNumber(f.dayRate)];
  const days = a && b ? daysOnHire(a, b) : 0;
  const cost = days && rate ? days * rate * 100 : 0;
  return (
    <PopForm title="Add rental" submit="Add rental" run={async () => {
      if (!contractors.length) return "Add a contractor first";
      if (!a || !b) return `${a ? "Planned off-hire" : "On hire from"} is not a real date`;
      if (rate === null) return "Day rate must be a number";
      return act("rental.add", { ...f, contractorId: +f.contractorId, siteId: +f.siteId, startOn: a, endOn: b, dayRate: Math.round(rate * 100) }, { done: (r: { code: string }) => `${r.code} added` });
    }}>
      <div className="grid2"><Field label="Equipment" value={f.name} onChange={on("name")} placeholder="Forklift, 10 t" autoFocus />
        <Pick label="Contractor" value={f.contractorId} onChange={(e) => set({ ...f, contractorId: +e.target.value, currency: contractors.find((c) => c.id === +e.target.value)!.currency })} options={contractors.map((c) => [c.id, c.name])} /></div>
      <div className="grid2"><Field label="Serial number" value={f.serial} onChange={on("serial")} /><Field label="Waybill number" value={f.waybill} onChange={on("waybill")} /></div>
      <div className="grid2"><Field label="On hire from" value={f.startOn} onChange={on("startOn")} /><Field label="Planned off-hire" value={f.endOn} onChange={on("endOn")} /></div>
      <div className="grid2"><Pick label="Billed in" value={f.currency} onChange={on("currency")} options={[["NGN", "Naira"], ["USD", "US dollar"]]} /><Field label="Day rate" value={f.dayRate} onChange={on("dayRate")} inputMode="decimal" /></div>
      {sites.length > 1 && fields.length > 1 && <Pick label="Site" value={f.siteId} onChange={on("siteId")} options={sites.map((s) => [s.id, s.name])} />}
      <div className="note">{cost ? <>{plural(days, "day")}: <b className="b">{money(cost, f.currency)}</b>, about {money(Math.round(convert(cost, f.currency, other(f.currency), company.fxRate) / 100) * 100, other(f.currency))}</> : "The planned cost shows here once the dates and rate are in"}</div>
    </PopForm>
  );
}

export function OffHire({ id }: { id: number }) {
  const { refs, act } = useLive();
  const r = refs.rentals.find((x) => x.id === id);
  const con = refs.contractors.find((c) => c.id === r?.contractorId);
  const late = refs.rentals.filter((x) => x.endOn < refs.today);
  const [start] = useState(() => {
    if (!r || !con) return { to: "", message: "" };
    const what = r.name.split(",")[0].toLowerCase(), site = refs.sites.find((s) => s.id === r.siteId)?.name;
    const past = r.endOn < refs.today;
    return {
      to: con.contactName ? `${con.contactName}, ${con.name}` : con.name,
      message: `Hello ${firstWord(con.contactName ?? "there")},\n\nWe ${past ? "have finished" : "are finishing"} with the ${what}${site ? ` at ${site}` : ""} (${r.serial}), on hire under ${r.code} since ${dMonth(r.startOn)}. The planned off-hire date ${past ? "was" : "is"} ${dMonth(r.endOn)}.\n\nPlease stop the hire ${past ? "today" : "on that date"} and confirm the collection date. If you need us to backload it, we will book space on the next vessel.\n\nThank you,\n${refs.user.name}\n${refs.company.name}`,
    };
  });
  const [f, set] = useState(start);
  if (!r || !con) return <Gone what="rental" />;
  const n = late.indexOf(r);
  const next = n >= 0 ? late.slice(n + 1).find((x) => !x.asked) : undefined;
  return (
    <PopForm key={id} title="Request off-hire" sub={`${r.name}.${n >= 0 && late.length > 1 ? ` ${n + 1} of ${late.length}` : ""}`} submit="Send request" stay run={async () => {
      const out = await act("rental.offhire", { id, ...f }, { quiet: true });
      if (!out.ok) return out;
      if (next) openPop("off-hire", { id: next.id }); else closePop();
    }}>
      <Field label="To" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} />
      <label className="field">Message<textarea className="input" style={{ height: 236, padding: 10 }} value={f.message} onChange={(e) => set({ ...f, message: e.target.value })} /></label>
    </PopForm>
  );
}

export function ExtendHire({ id }: { id: number }) {
  const { refs, act } = useLive();
  const r = refs.rentals.find((x) => x.id === id);
  const [f, set] = useState({ endOn: r ? dMonthYear(addDays(r.endOn > refs.today ? r.endOn : refs.today, 7)) : "", reason: "" }), [was] = useState(r?.endOn);
  if (!r) return <Gone what="rental" />;
  const end = parseDate(f.endOn);
  const more = end ? daysOnHire(r.startOn, end) - daysOnHire(r.startOn, r.endOn) : 0;
  return (
    <PopForm title="Extend hire" sub={`${r.name}, ${r.code}`} submit="Save new date" run={async () => (end ? act("rental.extend", { id, endOn: end, reason: f.reason }, { done: `Off-hire is now ${dMonth(end)}`, was: { endOn: was } }) : "The new off-hire is not a real date")}>
      <div className="grid2"><Field label="Planned off-hire now" value={dMonthYear(r.endOn)} readOnly tabIndex={-1} style={{ background: "#f7fafc" }} /><Field label="New off-hire" value={f.endOn} onChange={(e) => set({ ...f, endOn: e.target.value })} autoFocus /></div>
      <Field label="Reason" value={f.reason} onChange={(e) => set({ ...f, reason: e.target.value })} placeholder="Optional, kept in the activity log" />
      <div className="note">{!end ? "Write the date as 7 January 2027" : more === 0 ? "This is the date it already has" : <>{plural(Math.abs(more), "day")} {more > 0 ? "more" : "fewer"}: <b className="b">{money(Math.abs(more) * r.dayRate, r.currency)}</b> {more > 0 ? "added to" : "off"} the planned cost</>}</div>
    </PopForm>
  );
}

export function MarkReturned({ id }: { id: number }) {
  const { refs, act } = useLive();
  const r = refs.rentals.find((x) => x.id === id);
  const [on, setOn] = useState(dMonthYear(refs.today));
  if (!r) return <Gone what="rental" />;
  const d = parseDate(on);
  const days = d ? daysOnHire(r.startOn, d) : 0;
  return (
    <PopForm title="Mark as returned" sub={`${r.name}, ${r.code}`} submit="Mark as returned" run={async () => (d ? act("rental.returned", { id, on: d }, { done: `${r.shortName} returned` }) : "The last day on hire is not a real date")}>
      <Field label="Last day on hire" value={on} onChange={(e) => setOn(e.target.value)} autoFocus />
      <div className="note">{days > 0 ? <>{plural(days, "day")}: <b className="b">{money(days * r.dayRate, r.currency)}</b> in total. Charging stops on this day.</> : "Write the date as 28 December 2026"}</div>
    </PopForm>
  );
}
