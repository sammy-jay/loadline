import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signOut } from "@/actions/auth";
import { getSession } from "@/lib/auth";
import { Split } from "../split";
import { Must } from "./must";

export const metadata: Metadata = { title: "Turn on the second step", robots: { index: false } };
/** Super admins come here first on servers that ask for a second step. */
export default async function Page() {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  if (!s.user.setUpSecond) redirect("/overview");
  return <Split line="Your company's records deserve more than a password." width={480}><div><h1 className="door-h">Turn on the second step</h1><p className="m">Super admins need it before they can go on.</p></div><Must /><form action={signOut}><button className="link">Sign out</button></form></Split>;
}
