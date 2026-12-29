import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import { can } from "@/lib/roles";
import { Team } from "./view";

export const metadata: Metadata = { title: "Team" };
export default async function Page() {
  const s = await requireSession();
  const all = can(s.user.role, "People and roles", "Full");
  const rows = await (await getDb()).select().from(t.users).where(eq(t.users.companyId, s.company.id)).orderBy(asc(t.users.id));
  return <Team rows={rows.filter((u) => all || u.status !== "removed").map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, siteId: u.siteId, status: u.status, lastActiveAt: u.lastActiveAt?.toISOString() ?? null, removedAt: u.removedAt?.toISOString() ?? null }))} />;
}
