import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { DEMO_EMAIL, DEMO_PASSWORD } from "@/db/seed";
import { Split } from "../split";
import { SignInForm } from "../forms";

export const metadata: Metadata = { title: "Sign in" };
export default async function Page() {
  if (await getSession()) redirect("/overview");
  return <Split line="Know what is on hire, what is in stock and what is on the boat."><SignInForm demo={process.env.DEMO_DATA ? { email: DEMO_EMAIL, password: DEMO_PASSWORD } : undefined} /></Split>;
}
