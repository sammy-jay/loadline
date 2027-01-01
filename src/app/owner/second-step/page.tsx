import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getOwner } from "@/owner/auth";
import { ownerSignOut } from "@/owner/doors";
import { Door, OwnerMust } from "@/owner/ui/doors";

export const metadata: Metadata = { title: "Turn on the second step" };
/** Every owner comes here first, until a stolen password is no longer enough to get in. */
export default async function Page() {
  const o = await getOwner();
  if (!o) redirect("/owner/sign-in");
  if (!o.setUpSecond) redirect("/owner");
  return <Door wide><div className="door-grid"><div><h1 className="door-h">Turn on the second step</h1><p className="m">This account reaches every company, so a password alone does not open it.</p></div><OwnerMust /><form action={ownerSignOut}><button className="link">Sign out</button></form></div></Door>;
}
