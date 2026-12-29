import type { HistoryRow, RentalRow } from "./tables";
import { local } from "@/lib/dates";

export type Past = { on: string; text: string; hollow?: boolean };
const newest = (a: Past, b: Past) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0);
export function rentalHistory(r: RentalRow, rows: HistoryRow[], today: string): Past[] {
  const out = rows.filter((h) => h.entityId === r.id && h.panel).map((h) => ({ on: local(h.at).date, text: h.text }));
  if (!r.returnedOn && r.endOn < today) out.push({ on: r.endOn, text: "Passed its off-hire date" });
  return out.sort(newest);
}
