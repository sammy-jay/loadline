import { APP_NAME } from "@/lib/app";
import type { DB } from "@/db";
import type { CompanyKind, Currency } from "@/db/schema";
import { AGO_SERVICES } from "@/lib/ago";
import { readPlan } from "@/billing/state";
import { now, today } from "@/lib/clock";
import { addDays } from "@/lib/dates";
import { hiddenBy, sidesOf } from "@/lib/sides";
import { touch } from "./engine";

type First = { name: string; email: string } & ({ passwordHash: string; /** They still have to show the address is theirs. */ confirm?: boolean } | { invited: true });
/** A company with its first site, the usual AGO services and its first super admin. The same whether they set it up themselves or the owner does. */
export async function newCompany(tx: DB, c: { name: string; field: string; site: string; currencies: Currency[]; kind?: CompanyKind; country?: string; answers?: Record<string, string> }, first: First) {
  const kind = c.kind ?? "operator", runs = sidesOf(kind).includes("in");
  const co = await tx.companies.add({ name: c.name.slice(0, 80), field: c.field.slice(0, 80), currencies: c.currencies, createdAt: now(), kind, country: c.country ?? "Nigeria", answers: c.answers ?? {}, hidden: hiddenBy(kind, c.answers ?? {}) });
  await tx.sites.add({ companyId: co.id, name: c.site.slice(0, 60), kind: runs ? "field" : "yard", port: c.site.slice(0, 60) });
  if (runs) await tx.agoServices.addAll(AGO_SERVICES.map((name, sort) => ({ companyId: co.id, name, sort })));
  const plan = await readPlan(tx);
  // The free days are fixed on the first one, so a later change of plan does not shorten them.
  if (plan.startedOn) await tx.billing.add({ id: co.id, trialEndsOn: addDays(today(), plan.trialDays) });
  const own = "passwordHash" in first;
  const user = await tx.users.add({ companyId: co.id, name: first.name.slice(0, 80), email: first.email, role: "Super admin", ...(own ? { passwordHash: first.passwordHash, side: sidesOf(kind)[0], ...(first.confirm ? { verifiedAt: null } : {}) } : { status: "invited" as const }) });
  const who = own ? user.name : APP_NAME;
  await touch(tx, co.id, { by: own ? user.id : null, who, entity: "settings" });
  await tx.activity.add({ companyId: co.id, at: now(), who, whoSub: own ? user.role : "Support", title: `${co.name} set up`, sub: "Settings", short: `${co.name} set up`, after: "Active", kind: "added", area: "Settings", entity: "settings" });
  return { co, user };
}
