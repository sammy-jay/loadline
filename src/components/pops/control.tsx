"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Draft } from "../assist";
import { useLive, usePart } from "../live";
import { closePop, Field, Pick, PopLink, Suggest } from "../ui";
import { Gone, Pop, PopForm } from "./base";
import type { ViewData } from "@/data/views";
import { addDays, dMonth, dMonthYear, parseDate } from "@/lib/dates";
import { money, parseNumber } from "@/lib/format";

const cents = (s: string) => { const n = parseNumber(s); return n === null ? null : Math.round(n * 100); };
const typed = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n / 100));
const MONEY: [string, string][] = [["NGN", "Naira"], ["USD", "US dollar"]];
type Ev = { target: { value: string } };

export function AddRequest() {
  const { refs, act } = useLive();
  const [f, set] = useState({ what: "hire", title: "", quantity: "1", unit: "off", siteId: refs.user.siteId ?? refs.sites.find((s) => s.kind === "field")?.id ?? refs.sites[0]?.id ?? 0, neededOn: dMonthYear(addDays(refs.today, 3)), days: "", cost: "", currency: refs.company.currencies[0] ?? "NGN", reason: "", budgetId: 0 });
  const on = (k: keyof typeof f) => (e: Ev) => set({ ...f, [k]: e.target.value });
  const here = f.title.trim().length > 2 ? refs.stock.filter((x) => x.onHand > 0 && f.title.toLowerCase().split(/[\s,]+/).some((w) => w.length > 3 && x.name.toLowerCase().includes(w))).slice(0, 3) : [];
  return (
    <PopForm title="Ask for something" submit="Send request" run={async () => {
      const d = parseDate(f.neededOn), q = parseNumber(f.quantity), cost = f.cost ? cents(f.cost) : 0, days = f.days ? parseNumber(f.days) : null;
      if (!d) return "The day you need it is not a real date";
      if (q === null) return "The quantity must be a number";
      if (cost === null) return "The cost must be a number";
      if (f.days && days === null) return "The days must be a number";
      return act("request.add", { ...f, siteId: +f.siteId, budgetId: +f.budgetId || null, quantity: q, neededOn: d, cost, days: f.what === "hire" ? days : null }, { done: (r: { number: string }) => `${r.number} sent for approval` });
    }}>
      <div className="grid2"><Pick label="You want to" value={f.what} onChange={on("what")} options={[["hire", "Hire it"], ["buy", "Buy it"]]} /><Field label="What you need" value={f.title} onChange={on("title")} placeholder="Forklift, 10 t" autoFocus /></div>
      {here.length > 0 && <div className="note">You already have {here.map((x) => `${x.name} (${x.onHand} ${x.unit}, ${refs.sites.find((s) => s.id === x.siteId)?.name ?? ""})`).join(", ")}</div>}
      <div className="grid3"><Field label="How many" value={f.quantity} onChange={on("quantity")} inputMode="decimal" /><Suggest label="Counted in" options={["off", "m", "joints", "sacks", "drums", "kg", "L"]} value={f.unit} onChange={on("unit")} /><Pick label="Site" value={f.siteId} onChange={on("siteId")} options={refs.sites.map((s) => [s.id, s.name])} /></div>
      <div className="grid2"><Field label="Needed on" value={f.neededOn} onChange={on("neededOn")} />{f.what === "hire" ? <Field label="For how many days" value={f.days} onChange={on("days")} inputMode="numeric" placeholder="30" /> : <span />}</div>
      <div className="grid2"><Field label="What it will cost, about" value={f.cost} onChange={on("cost")} inputMode="decimal" /><Pick label="In" value={f.currency} onChange={on("currency")} options={MONEY} /></div>
      {refs.budgets.length > 0 && <Pick label="Budget" value={f.budgetId} onChange={on("budgetId")} options={[[0, "None"], ...refs.budgets.map((b): [number, string] => [b.id, b.name])]} />}
      <label className="field">Why you need it<textarea className="input" style={{ height: 70, padding: 10 }} value={f.reason} onChange={on("reason")} /></label>
    </PopForm>
  );
}
export function DecideRequest({ id }: { id: number }) {
  const { act } = useLive(), q = usePart("requests")?.rows.find((x) => x.id === id), [answer, set] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  if (!q) return null;
  const go = async (approve: boolean) => { setBusy(true); const out = await act("request.decide", { id, approve, answer }, { done: approve ? `${q.number} approved` : `${q.number} declined` }); setBusy(false); if (out.ok) closePop(); else setError(out.error); };
  return (
    <Pop title={q.title} sub={`${q.number}, asked by ${q.by}`} foot={<><span className="error" role="alert">{error}</span><button className="btn" disabled={busy} onClick={() => void go(false)}>Decline</button><button className="btn primary" disabled={busy} onClick={() => void go(true)}>Approve</button></>}>
      <div className="body">
        <div className="said"><b>{q.what === "hire" ? "Hire" : "Buy"} {q.quantity} {q.unit === "off" ? "" : q.unit} for {q.site}{q.cost ? `, about ${money(q.cost, q.currency)}` : ""}</b>{q.reason && <p>{q.reason}</p>}<span className="s">Needed on {dMonth(q.neededOn)}{q.days ? `, for ${q.days} days` : ""}{q.budget ? `, from budget ${q.budget}` : ""}</span></div>
        {q.here.length > 0 && <div className="note yellow">You may already have it: {q.here.map((x) => `${x.name}, ${x.onHand} ${x.unit} at ${x.site}`).join("; ")}</div>}
        <label className="field">Your answer<textarea className="input" style={{ height: 70, padding: 10 }} value={answer} onChange={(e) => set(e.target.value)} placeholder="Needed when you decline" /></label>
      </div>
    </Pop>
  );
}
export function FinishRequest({ id }: { id: number }) {
  const { act } = useLive(), [how, set] = useState("");
  return <PopForm title="Finish this request" submit="Finish" run={() => act("request.done", { id, how }, { done: "Request finished" })}><Field label="How was it settled" value={how} onChange={(e) => set(e.target.value)} placeholder="Bought, or sent from another site" autoFocus /></PopForm>;
}
export function WithdrawRequest({ id }: { id: number }) {
  const { act } = useLive();
  return <PopForm title="Take this request back" submit="Take it back" cancel="Keep it" run={() => act("request.withdraw", { id }, { done: "Request taken back" })}><p className="m">Nobody has to decide on it any more.</p></PopForm>;
}

export function BudgetForm({ id }: { id?: number }) {
  const b = usePart("budgets")?.rows.find((x) => x.id === id);
  if (id && !b) return null;
  return <BudgetBody b={b} />;
}
function BudgetBody({ b }: { b?: { id: number; name: string; what: string; amount: number; currency: string; startOn: string; endOn: string | null } }) {
  const { refs, act } = useLive();
  const [f, set] = useState({ name: b?.name ?? "", what: b?.what ?? "well", amount: typed(b?.amount), currency: b?.currency ?? "USD", startOn: dMonthYear(b?.startOn ?? refs.today), endOn: b?.endOn ? dMonthYear(b.endOn) : "" });
  const on = (k: keyof typeof f) => (e: Ev) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title={b ? "Change budget" : "Add budget"} submit={b ? "Save" : "Add budget"} run={async () => {
      const amount = cents(f.amount), startOn = parseDate(f.startOn), endOn = f.endOn ? parseDate(f.endOn) : null;
      if (amount === null) return "The budget must be a number";
      if (!startOn || (f.endOn && !endOn)) return "That is not a real date";
      return act("budget.save", { ...f, id: b?.id, amount, startOn, endOn }, { done: b ? "Saved" : `${f.name} added` });
    }}>
      <div className="grid2"><Field label="Name" value={f.name} onChange={on("name")} placeholder="Okun Alpha well 4" autoFocus /><Pick label="What it is for" value={f.what} onChange={on("what")} options={[["well", "A well"], ["project", "A project"]]} /></div>
      <div className="grid2"><Field label="Budget" value={f.amount} onChange={on("amount")} inputMode="decimal" /><Pick label="In" value={f.currency} onChange={on("currency")} options={MONEY} /></div>
      <div className="grid2"><Field label="Starts on" value={f.startOn} onChange={on("startOn")} /><Field label="Ends on" value={f.endOn} onChange={on("endOn")} placeholder="Optional" /></div>
    </PopForm>
  );
}
export function CloseBudget({ id }: { id: number }) {
  const { act } = useLive();
  return <PopForm title="Close this budget" submit="Close budget" cancel="Keep it open" run={() => act("budget.close", { id }, { done: "Budget closed" })}><p className="m">Its hires and bills stay on it. Nothing new can be added, and you can open it again.</p></PopForm>;
}

export function StartCount({ to }: { to?: string }) {
  const { refs, act } = useLive(), router = useRouter(), have = refs.sites.filter((s) => refs.stock.some((x) => x.siteId === s.id)), [siteId, set] = useState(to ? +to : have[0]?.id ?? 0);
  return (
    <PopForm title="Count a whole site" submit="Start counting" stay run={async () => {
      const out = await act<{ id: number }>("count.start", { siteId: +siteId }, { done: "Count started" });
      if (out.ok) { closePop(); router.push(`/inventory/counts?id=${out.result.id}`); }
      return out;
    }}>
      <Pick label="Site" value={siteId} onChange={(e) => set(+e.target.value)} options={have.map((s) => [s.id, `${s.name}, ${refs.stock.filter((x) => x.siteId === s.id).length} materials`])} />
      <div className="note">Stock changes only after someone else has approved the count.</div>
    </PopForm>
  );
}

export function EditContractor({ id }: { id: number }) {
  const { refs, act } = useLive(), c = refs.contractors.find((x) => x.id === id), out = refs.side === "out";
  const [was] = useState(c && { name: c.name, service: c.service, contractNo: c.contractNo, contractValue: c.contractValue, endsOn: c.endsOn, contactName: c.contactName, contactEmail: c.contactEmail, address: c.address, countLast: c.countLast, breakdownPct: c.breakdownPct });
  const [f, set] = useState({ name: c?.name ?? "", service: c?.service ?? "", contractNo: c?.contractNo ?? "", contractValue: typed(c?.contractValue || null), endsOn: c?.endsOn ? dMonthYear(c.endsOn) : "", contactName: c?.contactName ?? "", contactEmail: c?.contactEmail ?? "", address: c?.address ?? "", countLast: c?.countLast === null || c?.countLast === undefined ? "" : String(c.countLast), breakdownPct: c?.breakdownPct === null || c?.breakdownPct === undefined ? "" : String(c.breakdownPct) });
  if (!c) return <Gone what="company" />;
  const on = (k: keyof typeof f) => (e: Ev) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title={`Change ${c.name}`} width={560} submit="Save" run={async () => {
      const contractValue = f.contractValue ? cents(f.contractValue) : 0, endsOn = f.endsOn ? parseDate(f.endsOn) : null, pct = f.breakdownPct ? parseNumber(f.breakdownPct) : null;
      if (contractValue === null) return "The contract value must be a number";
      if (f.endsOn && !endsOn) return "The end of the contract is not a real date";
      if (f.breakdownPct && pct === null) return "The breakdown charge must be a number";
      return act("contractor.edit", { ...f, id, contractValue, endsOn, countLast: f.countLast === "" ? null : f.countLast === "true", breakdownPct: pct }, { done: "Details saved", was });
    }}>
      <div className="grid2"><Field label="Name" value={f.name} onChange={on("name")} autoFocus /><Field label={out ? "What you do for them" : "Service"} value={f.service} onChange={on("service")} /></div>
      <div className="grid2"><Field label="Contact person" value={f.contactName} onChange={on("contactName")} /><Field label="Contact email" type="email" value={f.contactEmail} onChange={on("contactEmail")} /></div>
      <div className="grid3"><Field label="Contract number" value={f.contractNo} onChange={on("contractNo")} /><Field label="Contract value" value={f.contractValue} onChange={on("contractValue")} inputMode="decimal" /><Field label="Contract ends" value={f.endsOn} onChange={on("endsOn")} placeholder="Optional" /></div>
      <div className="grid2"><Pick label="Is the last day charged" value={f.countLast} onChange={on("countLast")} options={[["", `As in Settings (${refs.company.countLast ? "yes" : "no"})`], ["true", "Yes"], ["false", "No"]]} /><Field label="A breakdown day costs, % of the day rate" value={f.breakdownPct} onChange={on("breakdownPct")} inputMode="numeric" placeholder="0" /></div>
      {out && <Field label="Address on invoices" value={f.address} onChange={on("address")} placeholder="Optional" />}
    </PopForm>
  );
}

export function Dispute({ id, to }: { id: number; to?: string }) {
  const { act } = useLive(), v = usePart("bill", { id: String(id) });
  if (!v) return null;
  return <DisputeBody key={id} v={v} act={act} offer={to === "offer"} />;
}
function DisputeBody({ v, act, offer }: { v: ViewData<"bill">; act: ReturnType<typeof useLive>["act"]; offer: boolean }) {
  const { b, c } = v, d = b.dispute, [f, set] = useState({ amount: typed(offer ? d?.amount : v.wrong || null), text: offer ? "" : v.found.map((x) => x.text).join(".\n") + (v.found.length ? "." : "") });
  const a = cents(f.amount);
  return (
    <PopForm title={offer ? "Offer an amount" : "Dispute this bill"} sub={`${c.name}, ${b.number ?? b.period}`} submit={offer ? "Send offer" : "Send the dispute"} run={async () => {
      if (a === null) return "The amount must be a number";
      return offer ? act("dispute.offer", { id: b.id, amount: a, text: f.text }, { done: "Offer sent" }) : act("invoice.dispute", { id: b.id, amount: a, reason: f.text }, { done: `Dispute sent to ${c.name}` });
    }}>
      <Field label={offer ? "To take off the bill" : "How much is wrong"} value={f.amount} onChange={(e) => set({ ...f, amount: e.target.value })} inputMode="decimal" autoFocus />
      <label className="field">{offer ? "Message" : "What is wrong"}<textarea className="input" style={{ height: 120, padding: 10 }} value={f.text} onChange={(e) => set({ ...f, text: e.target.value })} /></label>
      {!offer && v.found.length > 0 && <Draft kind="dispute" id={b.id} had={f.text} onText={(text) => set((x) => ({ ...x, text }))} />}
      <div className="note">{a !== null && <>The bill would become <b className="b">{money(b.amount - a, c.currency)}</b>. </>}The rest can still be paid while you sort this out.</div>
    </PopForm>
  );
}
/** A hire that is past its end: asks the client, on the shared record or by sharing it first. */
export function ShareOrMessage({ id }: { id: number }) {
  const { refs } = useLive(), r = refs.rentals.find((x) => x.id === id);
  if (!r) return <Gone what="hire" />;
  return (
    <Pop title={r.name} sub="Past its planned off-hire date" foot={<button className="btn" onClick={closePop}>Close</button>}>
      <div className="body choices">
        {r.shared ? <PopLink m="off-hire" id={id} className="btn">Propose the last day to {r.shared}</PopLink> : <><PopLink m="share" id={id} className="btn">Share this hire, so you both agree on the dates</PopLink><PopLink m="off-hire" id={id} className="btn">Ask by email</PopLink></>}
        <PopLink m="extend" id={id} className="btn">Extend the hire</PopLink>
      </div>
    </Pop>
  );
}
