"use client";
import { APP_NAME } from "@/lib/app";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ViewData } from "@/data/views";
import type { Provider } from "@/db/schema";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Pop } from "@/components/pops/base";
import { Top } from "@/components/top";
import { Empty, Head, KV, Pill, Seg, type Tone } from "@/components/ui";
import { dmy, dMonthYear, daysBetween, local } from "@/lib/dates";
import { money, plural } from "@/lib/format";
import { MONTHS, PROVIDERS, stateWords, type PayState } from "@/lib/plan";

type Data = ViewData<"billing">;
const TONES: Record<PayState, Tone> = { off: "grey", free: "green", trial: "blue", paid: "green", due: "yellow", locked: "red" };
const NO_LINK = "This needs a connection. Nothing was charged.";

export function Billing(d: Data) {
  const { refs: { today } } = useLive(), pays = d.state !== "off" && d.state !== "free", late = d.state === "due" || d.state === "locked";
  return <>
    <Top title="Billing" sub={<Pill tone={TONES[d.state]}>{stateWords[d.state]}</Pill>} />
    <Back />
    <div className="split">
      <div className="main">
        <section className="sec">
          {d.state === "off" ? <><Head title="You pay nothing yet" /><p className="m">{APP_NAME} will cost {money(d.usual.amount, d.usual.currency)} a month for your whole company. We tell you before that starts, and you then get {plural(d.trialDays, "free day")} first.</p></>
            : d.state === "free" ? <><Head title={`${APP_NAME} is free for your company`} /><p className="m">There is nothing to pay.</p></>
            : <><Head title={late ? "Pay to carry on" : d.card ? "Pay ahead" : `Pay for ${APP_NAME}`} /><p className="m">{d.state === "locked" ? "Everything is still here and can be opened. Recording starts again the moment you pay." : d.state === "due" ? `Your team can work as usual until ${dMonthYear(d.lockOn!)}.` : `A payment adds to what you already have, so paying early never loses a day.`}</p></>}
          {pays && (d.ways.length ? <Pay d={d} /> : <p className="note yellow" style={{ marginTop: 14 }}>Online payment is not available right now. <a href="/contact">Write to us</a> to pay another way.</p>)}
        </section>
        <section className="sec-table"><Head title="Payments" />
          {d.rows.length ? <div className="scroll"><table className="tbl two-line fits rows end">
            <thead><tr><th style={{ width: "22%" }}>Date</th><th style={{ width: "38%" }}>Paid for</th><th className="r" style={{ width: "20%" }}>Amount</th><th className="r" style={{ width: "20%" }}><span className="sr">Receipt</span></th></tr></thead>
            <tbody>{d.rows.map((c) => { const ok = c.status !== "failed"; return <tr key={c.id}><th className="t"><b className="b5">{dmy(local(c.at).date)}</b><span className="s">{c.how ?? "By hand"}{c.test && ", test"}</span><span className="ph">{ok ? c.from && `${dmy(c.from)} to ${dmy(c.until!)}` : c.error}</span></th>
              <td>{ok ? c.from && `${dmy(c.from)} to ${dmy(c.until!)}` : <span className="red">{c.error}</span>}</td><td className="r v1">{money(c.amount, c.currency)}</td>
              <td className="r v2">{ok ? <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>{c.status === "refunded" && <Pill>Given back</Pill>}<a className="link" href={`/api/billing/receipt/${c.id}`} aria-label={`Receipt for ${dmy(local(c.at).date)}`}>Receipt</a></span> : <Pill tone="red">Not charged</Pill>}</td></tr>; })}</tbody></table></div>
            : <Empty icon="receipt" title="No payments yet" />}
        </section>
      </div>
      <aside className="aside">
        <section><Head title="Your plan" /><KV k="Price">{money(d.ways[0]?.amount ?? d.usual.amount, d.ways[0]?.currency ?? d.usual.currency)} a month</KV><KV k="Covers">Everyone, every page</KV>
          {d.until && <KV k={late ? "Ended" : d.state === "trial" ? "Free until" : "Paid until"}>{dMonthYear(d.until)}</KV>}
          {d.until && !late && daysBetween(today, d.until) <= 14 && <KV k="Days left">{daysBetween(today, d.until) || "Last day"}</KV>}</section>
        {pays && <Saved d={d} />}
      </aside>
    </div>
  </>;
}

/** Someone has just come back from the payment page. The server asks the provider whether it was paid. */
function Back() {
  const reference = useSearchParams().get("paid"), { refresh } = useLive(), [say, setSay] = useState<{ tone: string; text: string } | null>(null), asked = useRef("");
  useEffect(() => {
    if (!reference || asked.current === reference) return;
    asked.current = reference;
    void (async () => {
      setSay({ tone: "", text: "Checking your payment. One moment." });
      for (let n = 0; n < 24; n++) {
        const r = await fetch("/api/billing/check", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reference }) }).catch(() => null), out = (await r?.json().catch(() => null)) as { status?: string; until?: string | null } | null;
        if (r?.status === 404) return setSay(null);
        if (out?.status === "paid") {
          setSay({ tone: "green", text: `Thank you. ${APP_NAME} is paid until ${dMonthYear(out.until!)}, and the receipt is below.` });
          window.history.replaceState(null, "", "/billing");
          return void refresh();
        }
        if (out?.status && out.status !== "open") return setSay({ tone: "yellow", text: out.status === "failed" ? "This payment could not be counted. We have been told and will look at it." : "This payment was not finished. Nothing was charged." });
        if (n === 1) setSay({ tone: "yellow", text: "The payment is not confirmed yet. A bank transfer can take a few minutes. You can leave this page: it is counted as soon as it arrives." });
        await new Promise((ok) => setTimeout(ok, n < 4 ? 2500 : 10000));
      }
    })();
  }, [reference, refresh]);
  return say && <section className={`strip ${say.tone || "grey"}`} role="status"><p>{say.text}</p></section>;
}

function Pay({ d }: { d: Data }) {
  const [provider, setProvider] = useState<Provider>(d.ways[0].provider), [months, setMonths] = useState("1"), [again, setAgain] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const way = d.ways.find((w) => w.provider === provider) ?? d.ways[0], n = +months, amount = way.amount * n, auto = again && n === 1, late = d.state === "due" || d.state === "locked";
  const go = async () => {
    setBusy(true); setError("");
    const r = await fetch("/api/billing/pay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ provider: way.provider, months: n, auto, amount }) }).catch(() => null), out = (await r?.json().catch(() => ({}))) as { url?: string; error?: string } | undefined;
    if (r?.ok && out?.url) return window.location.assign(out.url);
    setBusy(false); setError(r ? (out?.error ?? "Something went wrong on our side. Nothing was charged.") : NO_LINK);
  };
  return (
    <form className="pay-form" onSubmit={(e) => { e.preventDefault(); if (!busy) void go(); }}>
      <fieldset><legend>How long</legend><Seg label="How many months" value={months} onPick={setMonths} items={MONTHS.map((m) => [String(m), plural(m, "month")] as [string, string])} /></fieldset>
      <fieldset><legend>Pay with</legend><div className="pay-ways">{d.ways.map((w) => <label key={w.provider} className="pay-way"><input type="radio" name="way" checked={w.provider === way.provider} onChange={() => setProvider(w.provider)} /><span className="grow min0"><b>{PROVIDERS[w.provider].name}</b><span className="s">{PROVIDERS[w.provider].takes}</span></span>{w.test ? <Pill tone="yellow">Test</Pill> : <span className="m">{money(w.amount, w.currency)}</span>}</label>)}</div></fieldset>
      {n === 1 && !d.card && <label className="check"><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /><span>Renew every month with this card<span className="s">{again ? `We charge ${money(way.amount, way.currency)} on the last day of each month you paid for, and write to you three days before. ${way.provider === "paystack" ? "Only a card can renew, not a transfer or USSD. " : ""}Stop it here at any time.` : "We write to you before the month ends, and you pay again yourself."}</span></span></label>}
      <div><div className="pay-sum"><span><b>{money(amount, way.currency)}</b><span className="s">{late ? "Recording is open again as soon as it is paid" : `Adds ${plural(n, "month")} after ${dMonthYear(d.until!)}`}</span></span><button className="btn primary" disabled={busy}>{busy ? "Opening" : `Pay with ${PROVIDERS[way.provider].name}`}</button></div>
        {error && <p className="error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
        <p className="s" style={{ marginTop: 12 }}>You enter your card on {PROVIDERS[way.provider].name}&rsquo;s own page. {APP_NAME} never sees the number.</p></div>
    </form>
  );
}

function Saved({ d }: { d: Data }) {
  const { refresh, toast } = useLive(), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const stop = async () => {
    setBusy(true); setError("");
    const r = await fetch("/api/billing/card", { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!r?.ok) return setError(r ? (((await r.json().catch(() => ({}))) as { error?: string }).error ?? "Something went wrong on our side") : "This needs a connection. Nothing was changed.");
    setAsk(false); toast("The renewal is stopped and the card is forgotten"); void refresh();
  };
  return <section><Head title="Monthly renewal" />
    {d.card ? <><div className="with-i" style={{ marginTop: 4 }}><Icon name="card" size={18} /><b className="b5">{d.card.name}</b></div><p className="m" style={{ margin: "8px 0 12px" }}>{d.until && d.until >= local(new Date()).date ? `Charged ${money(d.card.next.amount, d.card.next.currency)} on ${dMonthYear(d.until)}.` : `The last charge did not go through. Pay here to use another card.`}</p><button className="btn" onClick={() => setAsk(true)}>Stop renewal</button></>
      : <p className="m">Off. Nothing is charged by itself. To switch it on, tick the renewal when you pay for a month.</p>}
    {ask && <Pop title="Stop the monthly renewal?" onClose={() => setAsk(false)} foot={<><span className="error" role="alert">{error}</span><button className="btn" onClick={() => setAsk(false)}>Keep it</button><button className="btn primary" disabled={busy} onClick={stop}>Stop renewal</button></>}><div className="body"><p>{d.card?.name} is forgotten and not charged again. {d.until && `${APP_NAME} stays open until ${dMonthYear(d.until)}, and we write to you before it ends.`}</p></div></Pop>}
  </section>;
}
