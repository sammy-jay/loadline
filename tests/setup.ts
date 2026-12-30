import { randomUUID } from "node:crypto";
import { expect, inject } from "vitest";
import { getDb } from "@/db";
import { Refuse, run } from "@/actions";
import { readSession, type Session } from "@/lib/auth";
import { addSampleCompany } from "./company";

/** Each test file gets its own database with a sample company in it. */
export async function sample() {
  Object.assign(process.env, { MONGODB_URI: inject("mongo").replace("/loadline?", `/test-${randomUUID().slice(0, 8)}?`), SMTP_HOST: "", APP_URL: "http://loadline.test", TEST_NOW: "2026-12-28T14:54:00+01:00" });
  const db = await getDb();
  await addSampleCompany(db);
  const as = async (first: string): Promise<Session> => {
    const user = (await db.users.one({ email: `${first}@marlinridge.example` }))!, id = `test-${user.id}`;
    if (!(await db.sessions.one({ id }))) await db.sessions.add({ id, userId: user.id, expiresAt: new Date(Date.now() + 1e7) });
    return (await readSession(id))!;
  };
  const act = async (who: string, name: string, payload: unknown, opts?: Parameters<typeof run>[3]) => (await run(await as(who), name, payload, opts)).result as never;
  const refused = async (who: string, name: string, payload: unknown, says?: RegExp, opts?: Parameters<typeof run>[3]) => {
    const e = await run(await as(who), name, payload, opts).then(() => null, (x) => x);
    expect(e, `${name} should be refused`).toBeInstanceOf(Refuse);
    if (says) expect((e as Refuse).message).toMatch(says);
    return e as Refuse;
  };
  const stock = async (name: string, site: string) => (await db.stock.one({ shortName: name, siteId: (await db.sites.one({ name: site }))!.id }))!;
  return { db, as, act, refused, stock };
}
