import type { Reason } from "@/db/schema";
import { num } from "./format";

type Line = { reason: Reason; quantity: number | null; toStockId: number | null; fromStockId: number | null; rentalId: number | null; outcome: string | null; missing: boolean };
/** What a line on a manifest does to the inventory, before and after it is received. */
export function lineOutcome(l: Line, ctx: { from: string; to: string; stock: { id: number; onHand: number }[]; rentals: { id: number; code: string }[] }) {
  if (l.outcome) return l.outcome;
  if (l.reason === "Waste") return "Leaves inventory for good";
  if (l.reason === "Return" && l.quantity) {
    const s = ctx.stock.find((x) => x.id === l.toStockId);
    return s ? `${ctx.to} ${num(s.onHand)} to ${num(s.onHand + l.quantity)}` : `Joins ${ctx.to} stock`;
  }
  if (l.reason === "Repair" && l.quantity && l.fromStockId) return `${num(l.quantity)} off ${ctx.from} until fixed`;
  const r = ctx.rentals.find((x) => x.id === l.rentalId);
  if (l.reason === "Off-hire" && r) return `Ends rental ${r.code}`;
  return "No change to your stock";
}
