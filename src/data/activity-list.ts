import { getDb } from "@/db";
import type { Session } from "@/lib/auth";
import { addDays, moment } from "@/lib/dates";
import { canSeeActivity } from "./activity";

export const MOST = 3000;
export async function listActivity(s: Session, from: string, to: string) {
  const rows = await (await getDb()).activity.find({ companyId: s.company.id, at: { $gte: moment(from), $lt: moment(addDays(to, 1)) } }, { sort: { at: -1, id: -1 }, limit: MOST });
  return rows.filter((a) => canSeeActivity(s.user.role, a));
}
