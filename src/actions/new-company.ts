import type { DB } from "@/db";
import type { Currency } from "@/db/schema";
import { AGO_SERVICES } from "@/lib/ago";
import { readPlan } from "@/billing/state";
import { now, today } from "@/lib/clock";
import { addDays } from "@/lib/dates";
import { touch } from "./engine";

type First = { name: string; email: string } & ({ passwordHash: string } | { invited: true });
/** A company with its first site, the usual AGO services and its first super admin. The same whether they set it up themselves or the owner does. */
export async function newCompany(tx: DB, c: { name: string; field: string; site: string; currencies: Currency[] }, first: First) {
  const co = await tx.companies.add({ name: c.name.slice(0, 80), field: c.field.slice(0, 80), currencies: c.currencies, createdAt: now() });
  await tx.sites.add({ companyId: co.id, name: c.site.slice(0, 60), kind: "field", port: c.site.slice(0, 60) });
  await tx.agoServices.addAll(AGO_SERVICES.map((name, sort) => ({ companyId: co.id, name, sort })));
  const plan = await readPlan(tx);
  // The free days are fixed on the first one, so a later change of plan does not shorten them.
  if (plan.startedOn) await tx.billing.add({ id: co.id, trialEndsOn: addDays(today(), plan.trialDays) });
  const own = "passwordHash" in first;
  const user = await tx.users.add({ companyId: co.id, name: first.name.slice(0, 80), email: first.email, role: "Super admin", ...(own ? { passwordHash: first.passwordHash } : { status: "invited" as const }) });
  const who = own ? user.name : "Loadline";
  await touch(tx, co.id, { by: own ? user.id : null, who, entity: "settings" });
  await tx.activity.add({ companyId: co.id, at: now(), who, whoSub: own ? user.role : "Support", title: `${co.name} set up`, sub: "Settings", short: `${co.name} set up`, after: "Active", kind: "added", area: "Settings", entity: "settings" });
  return { co, user };
}
