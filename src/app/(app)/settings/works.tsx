"use client";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import type { CompanyKind, Tax } from "@/db/schema";
import { useLive } from "@/components/live";
import { useUnsaved } from "@/components/draft";
import { Field, Pick } from "@/components/ui";
import { parseNumber } from "@/lib/format";
import { dMonthYear, local } from "@/lib/dates";
import { KINDS, PAGES, sidesOf, type PageKey } from "@/lib/sides";

type Works = NonNullable<ViewData<"settings">["works"]>;
const text = (w: Works) => ({ ...w, standbyDays: String(w.standbyDays), agoAllowed: String(w.agoAllowed), payDays: String(w.payDays), taxes: w.taxes.map((t) => ({ name: t.name, pct: String(t.pct) })) });
/** How the company works: its kind, which pages it has, how days are counted, and what stands on its invoices. Saved together. */
export function WorksForm({ works }: { works: Works }) {
  const { act } = useLive(), [had, setHad] = useState(works), [f, set] = useState(() => text(works)), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(f) !== JSON.stringify(text(had)), sides = sidesOf(f.kind), out = sides.includes("out"), ins = sides.includes("in");
  // Someone else's change shows up as long as nothing was typed here.
  if (had !== works && JSON.stringify(had) !== JSON.stringify(works) && !dirty) { setHad(works); set(text(works)); }
  useUnsaved(dirty);
  const on = (k: "country" | "standbyDays" | "agoAllowed" | "payDays") => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }), paper = (k: keyof Works["letterhead"]) => (e: { target: { value: string } }) => set({ ...f, letterhead: { ...f.letterhead, [k]: e.target.value } });
  const save = async () => {
    const [standbyDays, agoAllowed, payDays] = [f.standbyDays, f.agoAllowed, f.payDays].map(parseNumber), taxes: Tax[] = f.taxes.map((t) => ({ name: t.name.trim(), pct: parseNumber(t.pct) ?? NaN }));
    if (standbyDays === null || agoAllowed === null || payDays === null) return setError("Days and litres must be numbers");
    if (taxes.some((t) => !t.name || Number.isNaN(t.pct))) return setError("Each tax needs a name and a percentage");
    setBusy(true); setError("");
    const r = await act("company.save", { ...f, standbyDays, agoAllowed, payDays, taxes, hidden: f.hidden }, { done: "Saved" });
    if (r.ok) { await r.fresh; setHad({ ...works, ...f, standbyDays, agoAllowed, payDays, taxes } as Works); } else setError(r.error);
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="works">
      <div className="grid2"><Pick label="What your company does" value={f.kind} onChange={(e) => set({ ...f, kind: e.target.value as CompanyKind })} options={(Object.keys(KINDS) as CompanyKind[]).map((k) => [k, KINDS[k].title])} /><Field label="Country" value={f.country} onChange={on("country")} /></div>
      <fieldset className="ticks"><legend>Pages in the menu</legend><div className="tick-row">{(Object.keys(PAGES) as PageKey[]).filter((p) => p !== "rentals" && (PAGES[p].sides as string[]).some((s) => sides.includes(s as "in"))).map((p) => <label key={p} className="check"><input type="checkbox" checked={!f.hidden.includes(p)} onChange={(e) => set({ ...f, hidden: e.target.checked ? f.hidden.filter((x) => x !== p) : [...f.hidden, p] })} />{PAGES[p].label}</label>)}</div><p className="s">Hiding a page deletes nothing.</p></fieldset>
      <div className="grid2"><Pick label="Is the last day of a hire charged" value={String(f.countLast)} onChange={(e) => set({ ...f, countLast: e.target.value === "true" })} options={[["true", "Yes"], ["false", "No"]]} />{ins ? <Field label="Point out standby after, days" value={f.standbyDays} onChange={on("standbyDays")} inputMode="numeric" /> : <span />}</div>
      {ins && <div className="grid2"><Field label="AGO difference that is fine, litres" value={f.agoAllowed} onChange={on("agoAllowed")} inputMode="decimal" /><span /></div>}
      {out && <><div className="grid2"><Field label="Clients pay within, days" value={f.payDays} onChange={on("payDays")} inputMode="numeric" /><Field label="Tax number" value={f.letterhead.taxNo} onChange={paper("taxNo")} /></div>
        <div className="grid2"><label className="field">Address on invoices<textarea className="input" value={f.letterhead.address} onChange={paper("address")} /></label><label className="field">Bank details on invoices<textarea className="input" value={f.letterhead.bank} onChange={paper("bank")} /></label></div>
        <div className="lines"><b style={{ display: "block", marginBottom: 8 }}>Taxes on invoices</b>{f.taxes.map((t, n) => <div key={n} className="tax-row"><Field label="Name" value={t.name} onChange={(e) => set({ ...f, taxes: f.taxes.map((x, k) => (k === n ? { ...x, name: e.target.value } : x)) })} placeholder="VAT" /><Field label="Percent" value={t.pct} onChange={(e) => set({ ...f, taxes: f.taxes.map((x, k) => (k === n ? { ...x, pct: e.target.value } : x)) })} inputMode="decimal" /><button type="button" className="link" onClick={() => set({ ...f, taxes: f.taxes.filter((_, k) => k !== n) })}>Remove</button></div>)}{f.taxes.length < 5 && <button type="button" className="btn" onClick={() => set({ ...f, taxes: [...f.taxes, { name: "", pct: "" }] })}>Add a tax</button>}</div></>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="acts"><button className="btn primary" disabled={busy || !dirty}>{busy ? "Saving" : "Save"}</button>{dirty && <button type="button" className="btn" onClick={() => { set(text(works)); setError(""); }}>Put back</button>}</div>
    </form>
  );
}
/** Turning the assistant on or off for the company. Only there when it is set up. */
export function Assistant({ ai }: { ai: NonNullable<ViewData<"settings">["ai"]> }) {
  const { act } = useLive(), [busy, setBusy] = useState(false), dollars = (n: number) => `$${(n / 1e6).toFixed(2)}`;
  const turn = async (on: boolean) => { setBusy(true); await act("ai.set", { on }, { done: on ? "The assistant is on" : "The assistant is off" }); setBusy(false); };
  return <div><label className="check"><input type="checkbox" checked={ai.on} disabled={busy} onChange={(e) => void turn(e.target.checked)} />Use the assistant</label>
    <p className="s" style={{ marginTop: 8 }}>It reads invoices and waybills, drafts messages and finds answers. You check everything before it is saved or sent. What it reads goes to Anthropic in the United States.</p>
    {ai.on && <p className="s" style={{ marginTop: 8 }}>{dollars(ai.used)} of {dollars(ai.most)} used this month.</p>}</div>;
}
/** Everything the company has, to take away, and asking to close the account. */
export function Leave({ closing }: { closing: string | null }) {
  const { act } = useLive(), [asked, ask] = useState(false), [why, setWhy] = useState(""), [busy, setBusy] = useState(false);
  const go = async (close: boolean) => { setBusy(true); const r = await act("company.close", { close, why }, { done: close ? "We got your request" : "The account stays open" }); setBusy(false); if (r.ok) ask(false); };
  return <div>
    <div className="acts" style={{ marginTop: 0 }}><a className="btn" href="/api/export">Download everything</a></div><p className="s" style={{ margin: "8px 0 18px" }}>One ZIP with a spreadsheet for each kind of record, and your files.</p>
    {closing ? <p>You asked to close this account on {dMonthYear(local(new Date(closing)).date)}. Nothing is deleted before we have talked to you. <button className="link" disabled={busy} onClick={() => void go(false)}>Keep the account</button></p>
      : asked ? <div><label className="field">Why are you leaving<textarea className="input" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Optional" /></label><div className="acts"><button className="btn" onClick={() => ask(false)}>Stay</button><button className="btn primary" disabled={busy} onClick={() => void go(true)}>Ask to close the account</button></div><p className="s" style={{ marginTop: 8 }}>Nothing is deleted right away. We write to you first.</p></div>
        : <button className="link" onClick={() => ask(true)}>Close this account</button>}
  </div>;
}
