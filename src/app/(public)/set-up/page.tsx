import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Split } from "../split";
import { SetUpForm } from "../forms";
import { publicPlan } from "../(site)/price";
import { money, plural } from "@/lib/format";
import { getDb } from "@/db";
import { readKey } from "@/share/company";

export const metadata: Metadata = { title: "Set up your company" };
export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  if (await getSession()) redirect("/overview");
  // Who comes from a shared hire starts with what we already know.
  const x = (await searchParams).from, token = typeof x === "string" ? x : "", key = token ? await readKey(await getDb(), token) : null;
  const from = key && key.link.status === "invited" ? { token, kind: key.link.fromSide === "in" ? "service" as const : "operator" as const, company: key.link.toName, email: key.key.email, who: key.link.who ?? "", by: key.link.fromName } : null;
  const plan = await publicPlan(), price = `${plan.startedOn ? `Free for ${plural(plan.trialDays, "day")}, then` : "Free for now, and later"} ${money(plan.ngn, "NGN")} a month for the whole company. No card needed.`;
  return <Split line="One record of each hire, from the first day to the last bill." width={440}><SetUpForm price={price} from={from} /></Split>;
}
