import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, pausedHere } from "@/lib/auth";
import { Split } from "../split";
import { SignInForm } from "../forms";

export const metadata: Metadata = { title: "Sign in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const x = (await searchParams).next, next = typeof x === "string" && /^\/hire\/[\w-]{20,100}$/.test(x) ? x : undefined;
  if (await getSession()) redirect(next ?? "/overview");
  return <Split line="Know what is on hire, what is in stock and what is on the boat."><SignInForm paused={await pausedHere()} next={next} /></Split>;
}
