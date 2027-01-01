import { APP_NAME } from "@/lib/app";
import type { DB, Row } from "@/db";
import { tables, type PlanRow } from "@/db/schema";
import { today } from "@/lib/clock";
import { standing } from "@/lib/plan";

const PLAN = "plan";
/** The plan as it is now. Until an owner changes something, the usual one. */
export const readPlan = async (db: DB): Promise<PlanRow> => (await db.plan.one({ id: PLAN })) ?? ({ id: PLAN, ...tables.plan.blank } as PlanRow);
export const savePlan = (tx: DB, to: Partial<Omit<PlanRow, "id">>) => tx.plan.put({ id: PLAN }, to);

export async function standingOf(db: DB, companyId: number) {
  const [plan, own] = await Promise.all([readPlan(db), db.billing.one({ id: companyId })]);
  return { plan, own, ...standing(plan, own, today()) };
}
/** True when a company has not paid for so long that it can only read. */
export const isLocked = async (db: DB, companyId: number) => (await standingOf(db, companyId)).state === "locked";
/** The companies the app works for by itself: alerts, reminders and reports. Not those that are paused or did not pay. */
export async function working(db: DB): Promise<Row<"companies">[]> {
  const [list, plan, own] = await Promise.all([db.companies.find({ pausedAt: null }), readPlan(db), db.billing.find({})]), of = new Map(own.map((b) => [b.id, b])), on = today();
  return list.filter((c) => standing(plan, of.get(c.id) ?? null, on).state !== "locked");
}
export const LOCKED = `${APP_NAME} is read-only until your company pays. A super admin or finance can do that on the Billing page.`;
