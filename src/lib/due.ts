import type { Tone } from "@/components/ui";
import { dueState } from "./calc";
import { wdm } from "./dates";
import { plural } from "./format";

/** What the pill says about a balance and the day it must be paid. */
export function duePill(balance: number, dueOn: string | null, today: string): { tone: Tone; label: string } {
  const d = dueState(balance, dueOn, today);
  if (d.key === "settled") return { tone: "green", label: "Settled" };
  return d.key === "late" ? { tone: "red", label: `${plural(d.days, "day")} late` } : { tone: d.key === "soon" ? "yellow" : "grey", label: wdm(dueOn!) };
}
