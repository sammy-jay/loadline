import type { DB } from "@/db";
import { Refuse } from "@/actions/refuse";

/** Stops someone, or a program, from trying the same thing over and over. */
export async function allow(db: DB, id: string, most: number, minutes: number) {
  const clock = new Date(), had = await db.limits.take({ id, until: { $gt: clock } }, {}, { n: 1 });
  if (!had) { await db.limits.put({ id }, { n: 1, until: new Date(+clock + minutes * 60000) }); return; }
  if (had.n > most) throw new Refuse("That was tried too often. Wait a while, then try again.", 429);
}
