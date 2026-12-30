import type { DB } from "@/db";

export async function activityFor(db: DB, title: string) {
  const row = (await db.activity.find({}, { sort: { id: -1 } })).find((a) => a.title.includes(title));
  if (!row) throw new Error(`Nothing in the log about "${title}"`);
  return row;
}
