import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "../parts";
import { ContactForm } from "./form";

export const metadata: Metadata = { title: "Contact", description: `Ask a question about ${APP_NAME}.`, alternates: { canonical: "/contact" } };
export default function Page() {
  const mail = process.env.CONTACT_EMAIL;
  return <>
    <PageHead title="Ask us about your field" lead="Tell us what you track today and where it goes wrong. We reply by email." />
    <section className="band"><div className="two even contact">
      <ContactForm />
      <div className="prose"><h2>Before you write</h2><p>Many answers are on the <Link href="/help">help page</Link>, including imports, offline work and roles.</p><p>If you cannot sign in, <Link href="/forgot">choose a new password</Link>. For access to your company, ask the person who invited you. We cannot change someone&rsquo;s role for you.</p>{mail && <p>You can also email <a href={`mailto:${mail}`}>{mail}</a>.</p>}</div>
    </div></section>
  </>;
}
