import type { Metadata } from "next";
import Link from "next/link";
import { readToken } from "@/lib/tokens";
import { Split } from "../../split";
import { PasswordForm } from "../../forms";

export const metadata: Metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const who = await readToken(token, "reset");
  return (
    <Split line="Know what is on hire, what is in stock and what is on the boat.">
      {who ? <PasswordForm kind="reset" token={token} email={who.email} head="Choose a new password" line={`For ${who.name} at ${who.company}.`} />
        : <><div><h1 className="door-h">This link no longer works</h1><p className="m">It was already used or is more than one hour old.</p></div><p><Link href="/forgot">Send a new link</Link></p></>}
    </Split>
  );
}
