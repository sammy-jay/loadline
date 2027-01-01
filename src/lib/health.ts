import { getDb, type DB } from "@/db";
import { mailbox } from "./mail";

/* Asked every few minutes by a service outside this server, which warns the owner when the answer is not "ok" or does not come. */
export type Health = { ok: boolean; database: "ok" | "no answer"; background: "running" | "stopped" | "not known"; email: "ok" | "failing" | "not connected" | "not known" };
const MINUTE = 60000;
/** Whether the outside service asked in the last 20 minutes. */
export const watched = (x: { until: Date } | null) => !!x && Date.now() - +x.until < 20 * MINUTE;

const wait = <T,>(p: Promise<T>, ms: number) => { let t: ReturnType<typeof setTimeout>; return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("No answer")), ms); })]).finally(() => clearTimeout(t)); };
/** `up`: how long this server has been running. Right after a start, the background work gets a moment to begin. */
export async function look(db: DB, clock = new Date(), up = process.uptime() * 1000): Promise<Health> {
  const box = mailbox();
  const [beat, stuck, sent] = await Promise.all([
    db.jobs.one({ id: "beat" }),
    // Several emails that keep failing while none gets through means the mailbox, not one wrong address.
    box ? db.messages.count({ status: { $in: ["waiting", "sending"] }, tries: { $gte: 2 }, at: { $lt: new Date(+clock - 30 * MINUTE) } }) : 0,
    box ? db.messages.count({ status: "sent", sentAt: { $gt: new Date(+clock - 60 * MINUTE) } }) : 0,
  ]);
  const background = up < 3 * MINUTE || (beat && +clock - +beat.until < 10 * MINUTE) ? "running" : "stopped", email = !box ? "not connected" : stuck >= 3 && !sent ? "failing" : "ok";
  await db.jobs.put({ id: "watch" }, { until: clock });
  return { ok: background === "running" && email !== "failing", database: "ok", background, email };
}

let last: { at: number; answer: Promise<Health> } | undefined;
/** However often it is asked, the database is read at most every 20 seconds. */
export function health(): Promise<Health> {
  if (!last || Date.now() - last.at > 20000) last = { at: Date.now(), answer: wait(getDb().then((db) => look(db)), 8000).catch((e) => { console.error("The health check failed:", (e as Error).message); return { ok: false, database: "no answer", background: "not known", email: "not known" } as const; }) };
  return last.answer;
}
