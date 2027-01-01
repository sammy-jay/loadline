"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLive } from "../live";
import { Field, Pick, Seg } from "../ui";
import { Gone, PopForm } from "./base";
import { dMonthYear, parseDate } from "@/lib/dates";
import { money } from "@/lib/format";
import { words } from "@/lib/sides";

/** Shares one hire with the company on the other side. */
export function ShareHire({ id }: { id: number }) {
  const { refs, act } = useLive(), r = refs.rentals.find((x) => x.id === id), con = refs.contractors.find((c) => c.id === r?.contractorId);
  const [f, set] = useState({ email: con?.contactEmail ?? "", who: con?.contactName ?? "", message: "" });
  if (!r || !con) return <Gone what="hire" />;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title={`Share with ${con.name}`} sub={`${r.name}, ${r.code}`} submit="Share and ask them" run={() => act("share.start", { rentalId: id, ...f }, { done: `Sent to ${con.name}` })}>
      <p className="m">You both work from the same dates and rates. Each change after this needs a yes from both sides.</p>
      <div className="grid2"><Field label="Who should confirm it" value={f.who} onChange={on("who")} placeholder="Name" autoFocus={!f.who} /><Field label="Their email" type="email" value={f.email} onChange={on("email")} placeholder="name@company.com" /></div>
      <label className="field">Message<textarea className="input" style={{ height: 70, padding: 10 }} value={f.message} onChange={on("message")} placeholder="Optional" /></label>
      <div className="note"><b className="b">They see:</b> the item, serial number, site, dates, standby days and rate.<br /><b className="b">They never see:</b> your notes, budget, files or other {words(refs.side).parties.toLowerCase()}.</div>
    </PopForm>
  );
}

/** What the other company said, and what we think of it. */
export function Answer({ id }: { id: number }) {
  const { refs, act } = useLive(), a = refs.asks.find((x) => x.stepId === id), router = useRouter();
  const span = a && a.from !== a.to && a.to < "2999";
  const [f, set] = useState({ say: "yes", reason: "", from: a ? dMonthYear(a.from) : "", to: a && a.to < "2999" ? dMonthYear(a.to) : "", collectOn: "", collectNote: "", match: a?.matches[0]?.id ?? 0, siteId: refs.sites.find((s) => s.name === a?.site)?.id ?? refs.sites.find((s) => s.kind === "field")?.id ?? 0 });
  if (!a) return <Gone what="question" />;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }), ends = a.kind === "offhire", fresh = a.kind === "start" && !a.rentalId;
  return (
    <PopForm title={a.item} sub={`${a.who}, ${a.company}`} submit={f.say === "yes" ? "Agree" : f.say === "date" ? "Send your date" : "Disagree"} run={async () => {
      const from = parseDate(f.from), to = f.to ? parseDate(f.to) : null, collectOn = f.collectOn ? parseDate(f.collectOn) : null;
      if (f.say === "date" && (!from || (span && !to))) return "That is not a real date";
      if (f.collectOn && !collectOn) return "The collection date is not a real date";
      const out = await act<{ rentalId?: number }>("share.answer", { stepId: id, agree: f.say === "yes", reason: f.reason, ...(f.say === "date" ? { from, ...(span ? { to } : {}) } : {}), ...(f.say === "yes" ? { collectOn, collectNote: f.collectNote, rentalId: fresh ? +f.match || null : undefined, siteId: fresh && a.side === "in" ? +f.siteId || null : undefined } : {}) }, { done: f.say === "yes" ? "Agreed. Both sides now show the same." : `Sent to ${a.company}` });
      if (out.ok && fresh && out.result?.rentalId && refs.side === a.side) router.push(`/rentals?id=${out.result.rentalId}`);
      return out;
    }}>
      <div className="said"><b>{a.text}</b>{a.note && <p>{a.note}</p>}<span className="s">{[a.serial && `Serial ${a.serial}`, a.site].filter(Boolean).join(", ")}</span></div>
      <Seg label="Your answer" value={f.say} onPick={(say) => set({ ...f, say })} items={[["yes", "Agree"], ["date", "Another date"], ["no", "Disagree"]]} />
      {f.say === "yes" && ends && <div className="grid2"><Field label={a.side === "out" ? "You collect it on" : "They can collect it on"} value={f.collectOn} onChange={on("collectOn")} placeholder="Optional, 30 December 2026" /><Field label="Collection plan" value={f.collectNote} onChange={on("collectNote")} placeholder="Optional" /></div>}
      {f.say === "yes" && fresh && <>
        {a.matches.length > 0 && <Pick label="Is this one of your hires already?" value={f.match} onChange={on("match")} options={[...a.matches.map((m): [number, string] => [m.id, m.label]), [0, "No, add it as a new hire"]]} />}
        {a.side === "in" && !+f.match && refs.sites.length > 1 && <Pick label="Your site" value={f.siteId} onChange={on("siteId")} options={refs.sites.map((s) => [s.id, s.name])} />}
        {a.dayRate !== null && <div className="note">The day rate is {money(a.dayRate, a.currency)}{a.standbyRate !== null ? `, and ${money(a.standbyRate, a.currency)} on standby` : ""}.{+f.match ? " Your hire takes over these dates and rates." : ""}</div>}
      </>}
      {f.say === "date" && <div className={span ? "grid2" : undefined}><Field label={span ? "First day" : "The right day"} value={f.from} onChange={on("from")} autoFocus />{span && <Field label="Last day" value={f.to} onChange={on("to")} />}</div>}
      {f.say !== "yes" && <label className="field">{f.say === "no" ? "Why not" : "Why"}<textarea className="input" style={{ height: 70, padding: 10 }} value={f.reason} onChange={on("reason")} placeholder={f.say === "no" ? `${a.company} sees this` : "Optional"} /></label>}
    </PopForm>
  );
}

export function StopShare({ id }: { id: number }) {
  const { act } = useLive(), [reason, set] = useState("");
  return (
    <PopForm title="Stop sharing this hire" submit="Stop sharing" cancel="Keep sharing" run={() => act("share.stop", { id, reason }, { done: "Not shared any more" })}>
      <p className="m">Both of you keep what was agreed so far. After this, each side changes only its own record.</p>
      <Field label="Reason" value={reason} onChange={(e) => set(e.target.value)} placeholder="Optional, they see it" />
    </PopForm>
  );
}

export function InviteParty({ id }: { id: number }) {
  const { refs, act } = useLive(), con = refs.contractors.find((c) => c.id === id);
  const [f, set] = useState({ email: con?.contactEmail ?? "", who: con?.contactName ?? "", message: "" });
  if (!con) return <Gone what="company" />;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title={`Connect with ${con.name}`} submit="Send the invitation" run={() => act("link.invite", { id, ...f }, { done: `Invitation sent to ${f.email}` })}>
      <p className="m">Once they accept, hires you share and {refs.side === "out" ? "invoices you send" : "bills they send"} show up in both accounts. Nothing else is shared.</p>
      <div className="grid2"><Field label="Who" value={f.who} onChange={on("who")} placeholder="Name" autoFocus={!f.who} /><Field label="Email" type="email" value={f.email} onChange={on("email")} placeholder="name@company.com" /></div>
      <label className="field">Message<textarea className="input" style={{ height: 70, padding: 10 }} value={f.message} onChange={on("message")} placeholder="Optional" /></label>
    </PopForm>
  );
}
export function StopLink({ id }: { id: number }) {
  const { refs, act } = useLive(), con = refs.contractors.find((c) => c.id === id);
  if (!con) return <Gone what="company" />;
  return <PopForm title={`Disconnect from ${con.name}`} submit="Disconnect" cancel="Stay connected" run={() => act("link.stop", { id }, { done: "Disconnected" })}><p className="m">All hires you share with them stop being shared. Both of you keep what was agreed so far.</p></PopForm>;
}
