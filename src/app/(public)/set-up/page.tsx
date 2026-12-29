import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Split } from "../split";
import { SetUpForm } from "../forms";

export const metadata: Metadata = { title: "Set up your company" };
export default async function Page() {
  if (await getSession()) redirect("/overview");
  return <Split line="Rentals, stock, AGO and backload in one place." width={420}><SetUpForm /></Split>;
}
