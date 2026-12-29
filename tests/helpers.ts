import { desc } from "drizzle-orm";
import type { DB } from "@/db";
import { schema as t } from "@/db";

export async function activityFor(db: DB, title: string) {
  const row = (await db.select().from(t.activity).orderBy(desc(t.activity.id))).find((a) => a.title.includes(title));
  if (!row) throw new Error(`Nothing in the log about "${title}"`);
  return row;
}
