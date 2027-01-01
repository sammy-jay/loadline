import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db";
import { allow } from "@/lib/limits";
import { dMonthYear } from "@/lib/dates";
import { money, plural } from "@/lib/format";
import { tokenId } from "@/lib/passwords";
import { lineTotal, quoteTotal } from "@/lib/quotes";
import { readQuote } from "@/share/guest";
import { Split } from "../../split";
import { QuoteForm } from "./form";

export const metadata: Metadata = { title: "A quote for you", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, db = await getDb(), found = await readQuote(db, token);
  if (!found) return <Split line="A clear price, and one click to say yes."><div><h1 className="door-h">This link no longer works</h1><p className="m">Ask whoever sent the quote for a new one.</p></div><p><Link href="/">Go to the front page</Link></p></Split>;
  await allow(db, `look:${tokenId(token)}`, 300, 60);
  const { q, from, to, late } = found, sum = quoteTotal(q);
  return (
    <Split line="A clear price, and one click to say yes." width={480}>
      <div><h1 className="door-h">{q.title}</h1><p className="m">Quote {q.number} from {from} for {to}</p></div>
      <div className="facts">{q.lines.map((l, n) => <div key={n}><span>{l.quantity > 1 ? `${l.quantity} x ` : ""}{l.text}<small>{plural(l.days, "day")} at {money(l.dayRate, q.currency)}</small></span><b>{money(lineTotal(l), q.currency)}</b></div>)}{sum.taxes.map((t) => <div key={t.name}><span>{t.name}, {t.pct}%</span><b>{money(t.amount, q.currency)}</b></div>)}<div className="all"><span>Total</span><b>{money(sum.total, q.currency)}</b></div></div>
      <p className="m">Starts on {dMonthYear(q.startOn)}. Valid until {dMonthYear(q.validUntil)}.</p>
      {q.note && <p className="note" style={{ whiteSpace: "pre-line" }}>{q.note}</p>}
      {q.status !== "sent" ? <p className={`note${q.status === "accepted" ? " green" : ""}`} role="status">{q.status === "accepted" ? "Accepted" : "Declined"}{q.decidedBy ? ` by ${q.decidedBy}` : ""}.</p> : late ? <p className="note yellow">This quote has run out. Ask {from} for a new one.</p> : <QuoteForm token={token} from={from} />}
    </Split>
  );
}
