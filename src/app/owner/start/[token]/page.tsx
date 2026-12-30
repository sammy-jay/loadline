import type { Metadata } from "next";
import Link from "next/link";
import { readLink } from "@/owner/auth";
import { Door, OwnerStart } from "@/owner/ui/doors";

export const metadata: Metadata = { title: "Owner account", referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, link = await readLink(token);
  return <Door>{link ? <OwnerStart token={token} link={link} /> : <div className="door-grid"><div><h1 className="door-h">This link no longer works</h1><p className="m">It was already used or is too old.</p></div><p><Link href="/owner/forgot">Get a new link</Link></p></div>}</Door>;
}
