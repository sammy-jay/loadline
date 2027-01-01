import { APP_NAME } from "@/lib/app";
import type { DB, Row } from "@/db";
import type { Session } from "@/lib/auth";
import type { Role, Side } from "@/db/schema";
import { sideOf } from "@/lib/sides";

/** Looks at the records the way one person would, for emails that are written when nobody is signed in. */
export async function seenBy(db: DB, companyId: number) {
  const company = await db.companies.one({ id: companyId });
  if (!company) return null;
  const sites = await db.sites.find({ companyId }, { sort: { id: 1 } });
  return {
    company, sites,
    as: ({ id, name, email, role, siteId, readAlerts, emails, side }: Row<"users">): Session => ({ id: "", company, sites, side: sideOf(company.kind, side), user: { id, name, email, role, siteId, readAlerts, emails } }),
    role: (role: Role, side: Side = "in"): Session => ({ id: "", company, sites, side: sideOf(company.kind, side), user: { id: 0, name: APP_NAME, email: "", role, siteId: null, readAlerts: [], emails: null } }),
  };
}
