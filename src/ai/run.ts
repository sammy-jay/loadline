import { z } from "zod";
import { getDb } from "@/db";
import { mustBePaid, Refuse } from "@/actions/engine";
import type { Session } from "@/lib/auth";
import { today } from "@/lib/clock";
import { fault } from "@/lib/faults";
import { allow } from "@/lib/limits";
import { NoAnswer, provider, type Job } from "./provider";

/** The most one company may use in a month, in millionths of a dollar. */
export const monthLimit = () => Math.round((Number(process.env.AI_MONTH_USD) || 5) * 1e6);
/** Held back while a question runs, so many at once cannot go far past the limit. */
const HOLD = 150000;
export const aiThere = () => !!provider();
export const aiOn = (s: Session) => aiThere() && s.company.aiOn;
export const usedThisMonth = async (companyId: number) => (await (await getDb()).aiUses.find({ companyId, month: today().slice(0, 7) })).reduce((n, x) => n + x.cost, 0);

const DOWN = "The assistant did not answer. You can still do it by hand.";
/** Asks the AI service one thing. The answer has to fit the shape, or it is not used. Only the kind and the cost are kept, never what was asked. */
export async function askAi<T>(s: Session, kind: string, shape: z.ZodType<T>, job: Omit<Job, "schema">): Promise<T> {
  const p = provider(), db = await getDb(), co = await db.companies.one({ id: s.company.id });
  if (!p || !co?.aiOn) throw new Refuse("The assistant is switched off. A super admin can turn it on in Settings.", 403);
  await mustBePaid(db, co.id);
  await allow(db, `ai:${s.user.id}`, 40, 60);
  const use = await db.aiUses.add({ companyId: co.id, month: today().slice(0, 7), kind, at: new Date(), cost: HOLD, ok: false, by: s.user.id });
  if ((await usedThisMonth(co.id)) > monthLimit()) { await db.aiUses.remove({ id: use.id }); throw new Refuse("The assistant reached its limit for this month. You can still do it by hand.", 429); }
  const { $schema: _, ...schema } = z.toJSONSchema(shape) as Record<string, unknown>;
  let cost = 0;
  try {
    const out = await p.run({ ...job, schema });
    cost = out.cost;
    const read = shape.safeParse(out.json);
    if (!read.success) throw new NoAnswer("The answer does not fit", cost);
    await db.aiUses.set({ id: use.id }, { cost, ok: true });
    return read.data;
  } catch (e) {
    await db.aiUses.set({ id: use.id }, { cost: e instanceof NoAnswer ? e.cost : cost });
    await fault("The assistant", new Error(e instanceof NoAnswer ? e.message : (e as Error).name));
    throw new Refuse(DOWN, 503);
  }
}
