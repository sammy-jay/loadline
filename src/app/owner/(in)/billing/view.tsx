"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Empty, Field, Find, Head, I, Kpi, KV, matches, Pill, Tabs, useChoice } from "@/components/ui";
import { daysBetween, dMonthYear, dmy, monthName } from "@/lib/dates";
import { money, num, plural } from "@/lib/format";
import { PROVIDERS, type PayState } from "@/lib/plan";
import { CopyLine, major, minor, Payments, PayPill, RecordPayment } from "@/owner/ui/billing";
import { OwnerForm } from "@/owner/ui/form";
import { useOwner } from "@/owner/ui/live";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

type Data = ViewOf<"billing">;
type Row = Data["rows"][number];
const RANK: Record<PayState, number> = { locked: 0, due: 1, trial: 2, paid: 3, off: 4, free: 5 };
export function Billing(d: Data) {
  const { shell: { today } } = useOwner(), [tab, setTab] = useChoice<"companies" | "payments">("tab", "companies"), [find, setFind] = useState(""), [ask, setAsk] = useState<"" | "plan" | "start" | "stop" | "record">("");
  const { plan, rows, payments, setups } = d, on = !!plan.startedOn, ready = setups.some((s) => s.on), close = () => setAsk("");
  const count = (...states: PayState[]) => rows.filter((c) => !c.paused && states.includes(c.pay.state)).length, paying = count("paid"), late = count("due", "locked");
  const list = rows.filter((c) => matches(find, c.name)).sort((a, b) => RANK[a.pay.state] - RANK[b.pay.state] || (a.pay.until ?? "").localeCompare(b.pay.until ?? "") || a.name.localeCompare(b.name)), shown = payments.filter((p) => matches(find, p.company, p.reference, p.how));
  return <>
    <OwnerTop title="Billing" sub={on ? `Charging since ${dMonthYear(plan.startedOn!)}` : "Nobody is charged yet"}>{on && <button className="btn" onClick={() => setAsk("record")}><Icon name="plus" size={14} />Record a payment</button>}<button className="btn" onClick={() => setAsk("plan")}>Change price</button></OwnerTop>
    {!on ? <section className="strip"><I name="card" tone="blue" /><p><b>Everyone uses {APP_NAME} for free until you start charging.</b> {ready ? `Each company then gets ${plural(plan.trialDays, "free day")}, and pays ${money(plan.ngn, "NGN")} a month after that.` : "Connect Paystack or Stripe first, as shown on this page."}</p><button className="btn primary" disabled={!ready} onClick={() => setAsk("start")}>Start charging</button></section>
      : !ready ? <section className="strip red"><I name="alert" tone="red" /><p><b>Companies cannot pay online.</b> No payment provider is connected. You can still record payments by hand.</p></section>
      : setups.some((s) => s.on && !s.live) && <section className="strip red"><I name="alert" tone="red" /><p><b>A test key is in use.</b> Anyone can pay with a test card and no money arrives. Use the live key before real companies pay.</p></section>}
    <section className="kpis">
      <Kpi label={`Received in ${monthName(today)}`} value={money(d.month.ngn, "NGN")} note={d.month.usd ? `and ${money(d.month.usd, "USD")}` : ""} />
      <Kpi label="Paying" value={num(paying)} note={paying ? `${money(paying * plan.ngn, "NGN")} a month` : ""} />
      <Kpi label="In their free days" value={num(count("trial"))} />
      <Kpi label="Payment due" value={num(late)} bad={late > 0} note={count("locked") ? `${count("locked")} read-only` : ""} />
    </section>
    <div className="split">
      <div className="main">
        <Tabs value={tab} onPick={setTab} items={[["companies", "Companies", rows.length], ["payments", "Payments", payments.length]]}><Find label={tab === "companies" ? "Company" : "Company or reference"} value={find} onChange={setFind} /></Tabs>
        {tab === "payments" ? <Payments rows={shown} /> : list.length ? <div className="scroll"><table className="tbl wide two-line rows">
          <thead><tr><th style={{ width: "36%" }}>Company</th><th style={{ width: "22%" }}>Until</th><th style={{ width: "20%" }}>Renews</th><th className="r" style={{ width: "22%" }}>Status</th></tr></thead>
          <tbody>{list.map((c) => <tr key={c.id} className="go-ph"><th className="t"><Link className="row-link" href={`/owner/companies/${c.id}`}>{c.name}</Link><span className="s">{c.paused ? "Paused" : plural(c.people, "person", "people")}</span></th><td className="v2 s-in">{c.pay.until ? <>{dmy(c.pay.until)}<span className="s">{left(c, today)}</span></> : <span className="m">No end</span>}</td><td>{!c.pay.until ? null : c.pay.renews ? "By itself" : <span className="m">By hand</span>}</td><td className="r v1"><PayPill state={c.pay.state} /></td></tr>)}</tbody></table></div>
          : <Empty icon="building" title={find ? `Nothing matches "${find}"` : "No company yet"} />}
      </div>
      <aside className="aside">
        <section><Head title="The plan"><button className="link" onClick={() => setAsk("plan")}>Change</button></Head><KV k="A month">{money(plan.ngn, "NGN")}</KV>{plan.usd && <KV k="With Stripe">{money(plan.usd, "USD")}</KV>}<KV k="Free days at the start">{plan.trialDays}</KV><KV k="Read-only after">{plural(plan.graceDays, "day")} unpaid</KV><p className="s" style={{ marginTop: 10 }}>For a whole company, however many people use it.</p></section>
        {setups.map((s) => <Setup key={s.provider} s={s} />)}
        {on && <section><Head title="Stop charging" /><p className="m">Everyone uses {APP_NAME} for free again, until you start once more.</p><button className="btn danger" style={{ marginTop: 12 }} onClick={() => setAsk("stop")}>Stop charging</button></section>}
      </aside>
    </div>
    {ask === "plan" && <PlanForm plan={plan} mail={d.mailbox} onClose={close} />}
    {ask === "start" && <StartForm d={d} onClose={close} />}
    {ask === "stop" && <Stop onClose={close} />}
    {ask === "record" && <RecordPayment companies={rows.filter((c) => c.pay.state !== "free").map((c) => [c.id, c.name])} price={plan} onClose={close} />}
  </>;
}
function left(c: Row, today: string) {
  const n = daysBetween(today, c.pay.until!);
  return n > 1 ? `${num(n)} days left` : n === 1 ? "Ends tomorrow" : n === 0 ? "Ends today" : `${plural(-n, "day")} ago`;
}

const EVENTS = ["checkout.session.completed", "checkout.session.async_payment_succeeded", "checkout.session.expired", "payment_intent.succeeded", "charge.refunded", "charge.dispute.created"];
function Setup({ s }: { s: Data["setups"][number] }) {
  const { name, takes } = PROVIDERS[s.provider], stripe = s.provider === "stripe";
  return <section><Head title={name}><Pill tone={s.wrong ? "red" : !s.on ? "grey" : s.live ? "green" : "yellow"}>{s.wrong ? "Wrong key" : !s.on ? "Not connected" : s.live ? "Connected" : "Test key"}</Pill></Head>
    <p className="m">{takes}.</p>
    {s.wrong && <p className="note red" style={{ marginTop: 10 }}>What is in {s.setting} is not a secret key. A secret key starts with sk_live_ or sk_test_.</p>}
    {s.on && !s.hears && <p className="note yellow" style={{ marginTop: 10 }}>STRIPE_WEBHOOK_SECRET is empty, so payments are found a few minutes late.</p>}
    <details className="own-how" open={!s.on && !s.wrong ? undefined : false}><summary>{s.on ? "Its settings" : "How to connect it"}</summary>
      <ol>
        <li>Put the secret key from your {name} dashboard in the .env file, after {s.setting}.</li>
        <li>In {name}, add this webhook address. {name} uses it to say that a payment arrived.<CopyLine value={s.hook} label={`the ${name} webhook address`} /></li>
        {stripe && <><li>Pick these events for it.<CopyLine value={EVENTS.join(", ")} label="the events" /></li><li>Put its signing secret in the .env file, after STRIPE_WEBHOOK_SECRET.</li></>}
        <li>Start {APP_NAME} again.</li>
      </ol>
    </details>
  </section>;
}
function PlanForm({ plan, mail, onClose }: { plan: Data["plan"]; mail: boolean; onClose(): void }) {
  const { act } = useOwner(), [f, set] = useState({ ngn: major(plan.ngn), usd: plan.usd ? major(plan.usd) : "", trial: String(plan.trialDays), grace: String(plan.graceDays) }), ngn = minor(f.ngn), usd = f.usd.trim() ? minor(f.usd) : null, whole = (v: string) => (/^\d{1,3}$/.test(v.trim()) ? +v : null);
  return <OwnerForm title="Price and terms" sub="For one company, however many people use it" submit="Save" onClose={onClose} run={async () => {
    const trialDays = whole(f.trial), graceDays = whole(f.grace);
    if (ngn === null) return "Type the price in naira"; if (f.usd.trim() && usd === null) return "The price in dollars is not an amount"; if (trialDays === null || graceDays === null) return "Type the days as whole numbers";
    return act("billing.plan", { ngn, usd, trialDays, graceDays }, "Price and terms saved");
  }}>
    <div className="grid2"><Field label="Naira a month" inputMode="decimal" value={f.ngn} onChange={(e) => set({ ...f, ngn: e.target.value })} /><Field label="Dollars a month with Stripe" inputMode="decimal" value={f.usd} placeholder="Blank charges naira" onChange={(e) => set({ ...f, usd: e.target.value })} /></div>
    <div className="grid2"><Field label="Free days for a new company" inputMode="numeric" value={f.trial} onChange={(e) => set({ ...f, trial: e.target.value })} /><Field label="Days to pay after the end" inputMode="numeric" value={f.grace} onChange={(e) => set({ ...f, grace: e.target.value })} /></div>
    <p className="s">{plan.startedOn ? `A new price counts for the next payment. ${mail ? "Every company is told by email, and" : "No mailbox is connected, so tell your companies yourself."} ${mail ? "r" : "R"}enewals keep the lower price for a week.` : "The public pages show the new price at once."}</p>
  </OwnerForm>;
}
function StartForm({ d, onClose }: { d: Data; onClose(): void }) {
  const { act } = useOwner(), [tell, setTell] = useState(d.mailbox), test = d.setups.filter((s) => s.on && !s.live), n = d.rows.filter((c) => c.pay.state !== "free").length;
  return <OwnerForm title="Start charging?" submit="Start charging" onClose={onClose} run={() => act("billing.start", { tell }, "Charging has started")}>
    <p>{plural(n, "company", "companies")} on {APP_NAME} now {n === 1 ? "gets" : "get"} {plural(d.plan.trialDays, "free day")}. After that it costs {money(d.plan.ngn, "NGN")} a month. A company that does not pay for another {plural(d.plan.graceDays, "day")} becomes read-only. Nothing is ever deleted.</p>
    {test.length > 0 && <p className="note yellow">{test.map((s) => PROVIDERS[s.provider].name).join(" and ")} {test.length > 1 ? "use test keys" : "uses a test key"}. That is right for trying it out, but no real money arrives.</p>}
    {d.mailbox ? <label className="check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} />Tell their super admins and finance by email</label> : <p className="note yellow">No mailbox is connected, so nobody gets an email about it. They see it on their pages when three days are left.</p>}
  </OwnerForm>;
}
function Stop({ onClose }: { onClose(): void }) {
  const { act } = useOwner();
  return <OwnerForm danger title="Stop charging?" submit="Stop charging" onClose={onClose} run={() => act("billing.stop", {}, "Nobody is charged any more")}><p>No card is charged, nobody is asked to pay and companies that were read-only can record again. When you start again, everyone gets the free days first.</p></OwnerForm>;
}
