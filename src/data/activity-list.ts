import { and, desc, eq, gte, lt } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Session } from "@/lib/auth";
import { addDays, moment } from "@/lib/dates";
import { canSeeActivity } from "./activity";

export const MOST = 3000;
export async function listActivity(s: Session, from: string, to: string) {
  const rows = await (await getDb()).select().from(t.activity).where(and(eq(t.activity.companyId, s.company.id), gte(t.activity.at, moment(from)), lt(t.activity.at, moment(addDays(to, 1))))).orderBy(desc(t.activity.at), desc(t.activity.id)).limit(MOST);
  return rows.filter((a) => canSeeActivity(s.user.role, a));
}
