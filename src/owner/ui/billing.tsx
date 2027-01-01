"use client";
import { APP_NAME } from "@/lib/app";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Empty, Field, Head, KV, Pick, Pill, type Tone } from "@/components/ui";
import { addDays, dMonthYear, dmy, local, parseDate, when } from "@/lib/dates";
import { money, parseNumber, plural } from "@/lib/format";
import { MONTHS, PROVIDERS, stateWords, type PayState } from "@/lib/plan";
import type { ViewOf } from "../views";
import { OwnerForm } from "./form";
import { useOwner } from "./live";

const TONES: Record<PayState, Tone> = { off: "grey", free: "grey", trial: "blue", paid: "green", due: "yellow", locked: "red" };
export const PayPill = ({ state }: { state: PayState }) => <Pill tone={TONES[state]}>{stateWords[state]}</Pill>;
type Payment = ViewOf<"billing">["payments"][number];
type Prices = { ngn: number; usd: number | null };
/** "60,000" as kobo. Null when it is not an amount. */
export const minor = (typed: string) => { const n = parseNumber(typed.replace(/[₦$\s]/g, "")); return n === null || n <= 0 ? null : Math.round(n * 100); };
export const major = (n: number) => (n / 100).toLocaleString("en-US");

export function Payments({ rows, one }: { rows: Payment[]; one?: boolean }) {
  const { shell: { today } } = useOwner(), [undo, setUndo] = useState<Payment | null>(null);
  if (!rows.length) return <Empty icon="receipt" title="No payments yet">{one ? undefined : "Every payment shows here the moment it arrives."}</Empty>;
  return <><div className="scroll"><table className={`tbl two-line rows ${one ? "end" : "wide"}`}>
    <thead><tr>{!one && <th style={{ width: "26%" }}>Company</th>}<th style={{ width: one ? "26%" : "20%" }}>When</th><th style={{ width: one ? "36%" : "24%" }}>Paid with</th><th className="r" style={{ width: one ? "20%" : "15%" }}>Amount</th><th className="r" style={{ width: one ? "18%" : "15%" }}>Status</th></tr></thead>
    <tbody>{rows.map((p) => {
      const how = p.provider === "manual" ? `${p.how ?? "By hand"}, by ${p.by}` : `${PROVIDERS[p.provider].name}${p.how ? `, ${p.how}` : ""}`, span = p.from ? `${dmy(p.from)} to ${dmy(p.until!)}` : plural(p.months, "month");
      const say = <><span className="s wrap">{p.status === "failed" ? <span className="red">{p.error}</span> : span}</span>{p.note && <span className="s wrap">{p.note}</span>}</>;
      return <tr key={p.id}>{!one && <th className="t"><b className="b5">{p.company}</b><span className="ph">{when(p.at, today)}, {how}</span></th>}
        {one ? <th className="t"><b className="b5">{dmy(local(p.at).date)}</b><span className="ph">{how}</span></th> : <td>{when(p.at, today)}</td>}<td>{how}{say}</td><td className="r v1">{money(p.amount, p.currency)}{p.refunded > 0 && p.status === "paid" && <span className="s">{money(p.refunded, p.currency)} back</span>}</td>
        <td className="r v2"><span className="own-live">{p.provider === "manual" && p.status === "paid" && <button className="link" onClick={() => setUndo(p)}>Take back</button>}{p.disputed ? <Pill tone="red">Disputed</Pill> : p.status === "failed" ? <Pill tone="red">Not counted</Pill> : p.status === "refunded" ? <Pill>Given back</Pill> : p.live ? <Pill tone="green">Paid</Pill> : <Pill tone="yellow">Test</Pill>}</span></td></tr>;
    })}</tbody></table></div>
    {undo && <Undo p={undo} onClose={() => setUndo(null)} />}</>;
}
function Undo({ p, onClose }: { p: Payment; onClose(): void }) {
  const { act } = useOwner();
  return <OwnerForm danger title="Take this payment back?" sub={`${p.company}, ${money(p.amount, p.currency)}`} submit="Take back" onClose={onClose} run={() => act("billing.undo", { id: p.id }, "The payment was taken back")}><p>Use this when it was recorded by mistake or the money went back. It stays in the list, marked as given back, and the time it paid for is removed.</p></OwnerForm>;
}

export function RecordPayment({ companies, price, company, onClose }: { companies: [number, string][]; price: Prices; company?: number; onClose(): void }) {
  const { act, shell } = useOwner(), [f, set] = useState({ id: String(company ?? ""), months: "1", currency: "NGN" as "NGN" | "USD", amount: "", how: "Bank transfer", note: "" }), [key] = useState(() => crypto.randomUUID());
  const usual = (f.currency === "USD" ? price.usd : price.ngn) ?? 0, amount = f.amount.trim() ? minor(f.amount) : usual * +f.months || null, less = amount !== null && usual > 0 && amount < usual * +f.months;
  const one = companies.find(([id]) => id === company)?.[1];
  return <OwnerForm title="Record a payment" sub={one ?? "For money that did not come through Paystack or Stripe"} submit="Record payment" ready={!!f.id} onClose={onClose} run={async () => (amount === null ? "Type the amount you received" : act("billing.record", { id: +f.id, months: +f.months, amount, currency: f.currency, how: f.how, note: f.note, key }, shell.mailbox ? "Payment recorded, and the receipt is on its way" : "Payment recorded"))}>
    {!company && <Pick label="Company" value={f.id} onChange={(e) => set({ ...f, id: e.target.value })} options={[["", "Pick a company"], ...companies]} />}
    <div className="grid2"><Pick label="Pays for" value={f.months} onChange={(e) => set({ ...f, months: e.target.value })} options={[...MONTHS, 24].map((m) => [m, plural(m, "month")] as [number, string])} /><Pick label="How it was paid" value={f.how} onChange={(e) => set({ ...f, how: e.target.value })} options={["Bank transfer", "Cash", "Cheque", "Other"]} /></div>
    <div className="grid2"><Field label="Amount received" inputMode="decimal" value={f.amount} placeholder={usual ? major(usual * +f.months) : ""} onChange={(e) => set({ ...f, amount: e.target.value })} /><Pick label="Currency" value={f.currency} onChange={(e) => set({ ...f, currency: e.target.value as "NGN" | "USD" })} options={[["NGN", "Naira, ₦"], ["USD", "US dollar, $"]]} /></div>
    {less && <p className="note yellow">This is less than the usual {money(usual * +f.months, f.currency)}.</p>}
    <Field label="Note" value={f.note} maxLength={200} placeholder="Optional, such as the bank reference" onChange={(e) => set({ ...f, note: e.target.value })} />
    <p className="s">Record it only once the money is in your account. Their paid time moves on at once.</p>
  </OwnerForm>;
}

/** One company's payments, and what an owner can change about them. */
export function CompanyBilling({ c, bill }: { c: ViewOf<"company">["c"]; bill: ViewOf<"company">["bill"] }) {
  const [ask, setAsk] = useState<"" | "record" | "until" | "free">(""), { state, until, lockOn } = c.pay, pays = state !== "off" && state !== "free", close = () => setAsk("");
  return <section className="sec-table"><Head title={`Paying for ${APP_NAME}`}><PayPill state={state} /></Head>
    <div className="own-pay">
      <div>{state === "off" ? <p className="m">Nobody is charged yet. You can start that on the Billing page.</p> : state === "free" ? <p className="m">This company never pays.</p> : <>
        <KV k={state === "trial" ? "Free until" : state === "paid" ? "Paid until" : "Ended on"}>{dMonthYear(until!)}</KV>{(state === "due" || state === "locked") && <KV k={state === "due" ? "Read-only from" : "Read-only since"}>{dMonthYear(lockOn!)}</KV>}<KV k="Renews by itself">{bill.card ? `Yes, ${bill.card}` : "No"}</KV></>}</div>
      <div className="own-acts">{pays && <><button className="btn" onClick={() => setAsk("record")}>Record payment</button><button className="btn" onClick={() => setAsk("until")}>Change end date</button></>}<button className="btn" onClick={() => setAsk("free")}>{state === "free" ? "Let them pay again" : "Make free"}</button></div>
    </div>
    {bill.payments.length > 0 && <Payments rows={bill.payments} one />}
    {ask === "record" && <RecordPayment companies={[[c.id, c.name]]} company={c.id} price={bill.price} onClose={close} />}
    {ask === "until" && <Until c={c} onClose={close} />}
    {ask === "free" && <Free c={c} free={state !== "free"} card={bill.card} days={bill.trialDays} onClose={close} />}
  </section>;
}
function Until({ c, onClose }: { c: ViewOf<"company">["c"]; onClose(): void }) {
  const { act, shell: { today } } = useOwner(), from = c.pay.until! > today ? c.pay.until! : today, [day, setDay] = useState(dMonthYear(addDays(from, 7))), until = parseDate(day);
  return <OwnerForm title="Change the end date" sub={c.name} submit="Change date" onClose={onClose} run={async () => (until ? act("billing.until", { id: c.id, until }, `${c.name} runs until ${dMonthYear(until)}`) : "This is not a real date. Write it like 7 January 2027.")}>
    <p>{c.pay.until! >= today ? "It runs" : "It ran"} until {dMonthYear(c.pay.until!)}. Use this to give extra time, or to correct a mistake. No payment is recorded.</p><Field label="Last day" value={day} onChange={(e) => setDay(e.target.value)} />
  </OwnerForm>;
}
function Free({ c, free, card, days, onClose }: { c: ViewOf<"company">["c"]; free: boolean; card: string | null; days: number; onClose(): void }) {
  const { act } = useOwner();
  return <OwnerForm title={free ? `Make ${APP_NAME} free for ${c.name}?` : `Let ${c.name} pay again?`} submit={free ? "Make free" : "Let them pay again"} onClose={onClose} run={() => act("billing.free", { id: c.id, free }, free ? `${c.name} is free of charge` : `${c.name} pays again`)}>
    <p>{free ? `They are never asked to pay and never become read-only.${card ? ` Their ${card} is forgotten and not charged again.` : ""} You can change this back.` : `They get at least ${plural(days, "free day")} before a payment is due.`}</p>
  </OwnerForm>;
}
export function CopyLine({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return <div className="own-copy"><code>{value}</code><button type="button" className="btn" aria-label={`Copy ${label}`} title={copied ? "Copied" : "Copy"} onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true), () => {})}><Icon name={copied ? "check" : "copy"} size={15} /></button></div>;
}
