import type { Metadata } from "next";
import Link from "next/link";
import { readToken } from "@/lib/tokens";
import { Split } from "../../split";
import { PasswordForm } from "../../forms";

export const metadata: Metadata = { title: "Join your company", robots: { index: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const who = await readToken(token, "invite");
  return (
    <Split line="Know what is on hire, what is in stock and what is on the boat.">
      {who ? <PasswordForm kind="invite" token={token} email={who.email} head={`Join ${who.company}`} line={`Hello ${who.name}. Choose a password to start as ${who.role}.`} />
        : <><div><h1 className="door-h">This link no longer works</h1><p className="m">It was already used or is more than 7 days old. Ask your super admin to send it again.</p></div><p><Link href="/sign-in">Go to sign in</Link></p></>}
    </Split>
  );
}
