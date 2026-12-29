import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { Role } from "@/db/schema";
import { can, type Level, type Section } from "./roles";
import { newToken, tokenId } from "./passwords";
import { now } from "./clock";

const COOKIE = "loadline";
const { sessions, users, companies, sites } = schema;

export async function startSession(userId: number, keep: boolean) {
  const db = await getDb();
  const token = newToken();
  const days = keep ? 30 : 1;
  const expiresAt = new Date(Date.now() + days * 86400000);
  await db.insert(sessions).values({ id: tokenId(token), userId, expiresAt });
  await db.update(users).set({ lastActiveAt: now() }).where(eq(users.id, userId));
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.APP_URL?.startsWith("https") ?? false,
    ...(keep ? { expires: expiresAt } : {}),
  });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).delete(sessions).where(eq(sessions.id, tokenId(token)));
  jar.delete(COOKIE);
}

export type Session = {
  user: { id: number; name: string; email: string; role: Role; siteId: number | null; readAlerts: string[] };
  company: typeof companies.$inferSelect;
  sites: (typeof sites.$inferSelect)[];
};

export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  // Sessions run on the real clock, even when the sample company's clock is stopped.
  const [row] = await db.select({ user: users, company: companies }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId)).innerJoin(companies, eq(companies.id, users.companyId))
    .where(and(eq(sessions.id, tokenId(token)), gt(sessions.expiresAt, new Date()), eq(users.status, "active")));
  if (!row) return null;
  const places = await db.select().from(sites).where(eq(sites.companyId, row.company.id)).orderBy(sites.id);
  const { id, name, email, role, siteId, readAlerts } = row.user;
  return { user: { id, name, email, role, siteId, readAlerts }, company: row.company, sites: places };
});

/** For pages: sends people to sign in, or away from areas their role cannot open. */
export async function requireSession(section?: Section, level: Level = "View"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  if (section && !can(s.user.role, section, level)) redirect(`/no-access?area=${encodeURIComponent(section)}`);
  return s;
}
