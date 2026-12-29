"use client";
import { useState } from "react";
import type { Currency } from "@/db/schema";
import { show, total, type ShowIn } from "@/lib/format";

const RATE = 1500;
const OWED: [string, number, Currency, string, string][] = [
  ["Kestrel Lifting", 4440000, "USD", "16 days late", "red"], ["Ironleaf Fabrication", 3795000000, "NGN", "5 days late", "red"], ["Palmcourt Camps", 4260000000, "NGN", "Wed 30 Dec", "yellow"],
  ["Harrow Well Services", 7450000, "USD", "Mon 4 Jan", "yellow"], ["Brightwater Environmental", 1710000000, "NGN", "Fri 8 Jan", "grey"], ["Tidewell Marine", 3800000, "USD", "Mon 11 Jan", "grey"],
];
export function MoneyDemo() {
  const [as, set] = useState<ShowIn>("billed");
  return (
    <div className="bill">
      <div className="bill-top"><div><span>Owed to contractors</span><strong>{total(OWED.map(([, minor, currency]) => ({ minor, currency })), as === "NGN" ? "NGN" : "USD", RATE)}</strong></div>
        <div className="seg" role="group" aria-label="Show money in">{([["billed", "As billed"], ["USD", "USD"], ["NGN", "NGN"]] as [ShowIn, string][]).map(([k, t]) => <button key={k} aria-pressed={as === k} onClick={() => set(k)}>{t}</button>)}</div></div>
      <ul>{OWED.map(([who, minor, cur, due, tone]) => <li key={who}><b>{who}</b><span className={`pill ${tone}`}>{due}</span><em>{show(minor, cur, as, RATE)}</em></li>)}</ul>
      <p>At ₦1,500 to $1, a sample rate.</p>
    </div>
  );
}
