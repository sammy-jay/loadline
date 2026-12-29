import type { BackloadRow } from "@/data/tables";
import type { Reason } from "@/db/schema";
import { Icon } from "./icons";
import { dm, local } from "@/lib/dates";
import { tonnes } from "@/lib/format";

type B = Pick<BackloadRow, "status" | "packedBy" | "checkedBy" | "loadedBy" | "receivedBy" | "departedAt" | "dueAt">;
/** The five steps every load goes through. */
export function steps(b: B) {
  const done = { packing: 0, checked: 2, loaded: 3, sailing: 3, received: 5 }[b.status];
  const now = b.status === "received" ? -1 : done;
  const at = (d: Date | string | null) => (d ? local(d) : null);
  const left = at(b.departedAt), due = at(b.dueAt);
  return ([["Packed", b.packedBy], ["Checked", b.checkedBy], ["Loaded", b.loadedBy], ["Sailing", left ? `Left ${dm(left.date)}, ${left.time}` : null], ["Received", b.receivedBy]] as [string, string | null][])
    .map(([name, by], n) => ({ name, by: n < done ? by ?? "" : "", done: n < done, now: n === now, due: n === 3 && b.status === "sailing" ? due : null }));
}
export const Step = ({ done, now, size = 18 }: { done: boolean; now: boolean; size?: number }) => <span className={`step${done ? " done" : now ? " now" : ""}`} style={{ width: size, height: size, borderWidth: done ? 0 : size > 18 ? 2 : 1.5 }}>{done && <Icon name="check" size={size > 18 ? 12 : 11} />}</span>;

export const REASONS: [Reason, string][] = [["Waste", "red"], ["Return", ""], ["Repair", "slate"], ["Off-hire", "yellow"]];
export const reasonTone = (r: Reason) => REASONS.find(([x]) => x === r)![1];
export const byReason = (lines: { reason: Reason; kg: number }[]) => REASONS.map(([reason, tone]) => ({ reason, tone, kg: lines.filter((l) => l.reason === reason).reduce((n, l) => n + l.kg, 0) })).filter((r) => r.kg > 0).map((r) => ({ ...r, text: tonnes(r.kg) }));
