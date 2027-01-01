import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { cache } from "react";
import { getDb } from "@/db";
import { tables } from "@/db/schema";
import { readPlan } from "@/billing/state";
import { getSession } from "@/lib/auth";
import { money, plural } from "@/lib/format";

/** The price as the owner set it. A public page never breaks over it: without the database it shows the usual one. */
export const publicPlan = cache(async () => { try { return await readPlan(await getDb()); } catch { return tables.plan.blank as Awaited<ReturnType<typeof readPlan>>; } });

/** What it costs, as a bill with one line. */
export async function PriceCard() {
  const [plan, inside] = await Promise.all([publicPlan(), getSession()]), on = !!plan.startedOn;
  return (
    <div className="bill price">
      <span>For your whole company</span>
      <strong>{money(plan.ngn, "NGN")}<small> a month</small></strong>
      {plan.usd && <p>Or {money(plan.usd, "USD")} with a card from outside Nigeria</p>}
      <ul>
        <li><b>First {plural(plan.trialDays, "day")}</b><em>Free</em></li>
        <li><b>Each person you invite</b><em>Included</em></li>
        <li><b>Each site you add</b><em>Included</em></li>
        <li><b>Set-up fee</b><em>None</em></li>
      </ul>
      {!on && <p className="price-now">Nobody is charged yet. We write to you before that starts, and your free days begin then.</p>}
      <Link className="cta solid" href={inside ? "/overview" : "/set-up"}>{inside ? `Open ${APP_NAME}` : "Set up your company"}</Link>
    </div>
  );
}
