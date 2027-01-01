import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb, type Row } from "@/db";
import type { EmailChoice, Role, Side } from "@/db/schema";
import { sideOf } from "./sides";
import { can, type Level, type Section } from "./roles";
import { newToken, tokenId } from "./passwords";
import { now } from "./clock";
import { mustHave } from "./second";

const COOKIE = "loadline";

export async function startSession(userId: number, keep: boolean) {
  const db = await getDb();
  const token = newToken();
  const days = keep ? 30 : 1;
  const expiresAt = new Date(Date.now() + days * 86400000);
  await db.sessions.add({ id: tokenId(token), userId, expiresAt });
  await db.users.set({ id: userId }, { lastActiveAt: now() });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", secure: process.env.APP_URL?.startsWith("https") ?? false,
    ...(keep ? { expires: expiresAt } : {}),
  });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).sessions.remove({ id: tokenId(token) });
  jar.delete(COOKIE);
}

export type Session = {
  /** The session itself. Empty when the app works by itself, as for a report. */
  id: string;
  user: { id: number; name: string; email: string; role: Role; siteId: number | null; readAlerts: string[]; emails: EmailChoice | null; /** Has to turn on the second sign-in step before anything else. */ setUpSecond?: boolean };
  company: Row<"companies">;
  /** What they look at: what the company hires in, or what it hires out. */
  side: Side;
  sites: Row<"sites">[];
};

export const getSession = cache(async (): Promise<Session | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  return token ? readSession(tokenId(token)) : null;
});
/** Who a session belongs to, for as long as it lasts and they have access. */
export async function readSession(id: string): Promise<Session | null> {
  const db = await getDb();
  const held = await db.sessions.one({ id, expiresAt: { $gt: new Date() } });
  const user = held && (await db.users.one({ id: held.userId, status: "active" }));
  if (!user) return null;
  const [company, sites] = await Promise.all([db.companies.one({ id: user.companyId }), db.sites.find({ companyId: user.companyId }, { sort: { id: 1 } })]);
  // A paused company is shut for everyone in it, from the next request on.
  if (!company || company.pausedAt) return null;
  return { id, user: { id: user.id, name: user.name, email: user.email, role: user.role, siteId: user.siteId, readAlerts: user.readAlerts, emails: user.emails, ...(mustHave(user) ? { setUpSecond: true } : {}) }, company, side: sideOf(company.kind, user.side), sites };
}

/** For the sign-in page: the company this browser was signed in to, when that company is paused. */
export async function pausedHere() {
  const token = (await cookies()).get(COOKIE)?.value, db = await getDb();
  const held = token && (await db.sessions.one({ id: tokenId(token), expiresAt: { $gt: new Date() } })), user = held && (await db.users.one({ id: held.userId, status: "active" }));
  const company = user && (await db.companies.one({ id: user.companyId }));
  return company && company.pausedAt ? pausedText(company) : null;
}
export const pausedText = (c: { name: string; pausedWhy: string | null }) => `Access for ${c.name} is paused. ${c.pausedWhy ? `${c.pausedWhy.replace(/[.\s]+$/, "")}. ` : ""}Your records are safe.`;

/** For pages: sends people to sign in, or away from areas their role cannot open. */
export async function requireSession(section?: Section, level: Level = "View"): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  if (s.user.setUpSecond) redirect("/second-step");
  if (section && !can(s.user.role, section, level)) redirect(`/no-access?area=${encodeURIComponent(section)}`);
  return s;
}
