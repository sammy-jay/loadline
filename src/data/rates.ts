import { getDb } from "@/db";
import type { Session } from "@/lib/auth";

/** Naira to one dollar as it was on a day. A later change never alters a report about the past. */
export async function rateOn(s: Session, on: string): Promise<number> {
  const next = (await (await getDb()).rates.find({ companyId: s.company.id, on: { $gt: on } }, { sort: { on: 1 }, limit: 1 }))[0];
  return next?.was ?? s.company.fxRate;
}
