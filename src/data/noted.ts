import { getDb, type New } from "@/db";
import { touch } from "@/actions/touch";
import type { Session } from "@/lib/auth";
import { now } from "@/lib/clock";

/** Writes a line in the activity log for something that changed no record, such as a download. */
export async function noted(s: Session, line: Omit<New<"activity">, "companyId" | "at" | "who">) {
  await (await getDb()).transaction(async (tx) => {
    await touch(tx, s.company.id, { by: s.user.id, who: s.user.name });
    await tx.activity.add({ companyId: s.company.id, at: now(), who: s.user.name, whoSub: s.user.role, ...line });
  });
}
