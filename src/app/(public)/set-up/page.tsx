import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Split } from "../split";
import { SetUpForm } from "../forms";
import { publicPlan } from "../(site)/price";
import { money, plural } from "@/lib/format";

export const metadata: Metadata = { title: "Set up your company" };
export default async function Page() {
  if (await getSession()) redirect("/overview");
  const plan = await publicPlan(), price = `${plan.startedOn ? `Free for ${plural(plan.trialDays, "day")}, then` : "Free for now, and later"} ${money(plan.ngn, "NGN")} a month for the whole company. No card needed.`;
  return <Split line="Rentals, stock, AGO and backload in one place." width={420}><SetUpForm price={price} /></Split>;
}
