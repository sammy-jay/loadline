import { and, eq } from "drizzle-orm";
import { expect } from "vitest";
import { getDb, schema as t, type DB } from "@/db";
import { Refuse, run } from "@/actions";
import type { Session } from "@/lib/auth";

export { t, and, eq };
/** Each test file gets its own sample company in memory. */
export async function sample() {
  Object.assign(process.env, { DATA_DIR: "memory://", DEMO_DATA: "1", DATABASE_URL: "", SMTP_URL: "", DEMO_NOW: "2026-12-28T14:54:00+01:00" });
  const db = await getDb();
  const as = async (first: string): Promise<Session> => {
    const [user] = await db.select().from(t.users).where(eq(t.users.email, `${first}@marlinridge.example`));
    const [company] = await db.select().from(t.companies).where(eq(t.companies.id, user.companyId));
    return { user, company, sites: await db.select().from(t.sites).where(eq(t.sites.companyId, company.id)).orderBy(t.sites.id) };
  };
  const act = async (who: string, name: string, payload: unknown, opts?: Parameters<typeof run>[3]) => (await run(await as(who), name, payload, opts)).result as never;
  const refused = async (who: string, name: string, payload: unknown, says?: RegExp) => {
    const e = await run(await as(who), name, payload).then(() => null, (x) => x);
    expect(e, `${name} should be refused`).toBeInstanceOf(Refuse);
    if (says) expect((e as Refuse).message).toMatch(says);
    return e as Refuse;
  };
  const stock = async (name: string, site: string) => {
    const [row] = await db.select({ s: t.stock }).from(t.stock).innerJoin(t.sites, eq(t.sites.id, t.stock.siteId)).where(and(eq(t.stock.shortName, name), eq(t.sites.name, site)));
    return row?.s;
  };
  return { db: db as DB, as, act, refused, stock };
}
