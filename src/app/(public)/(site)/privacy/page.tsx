import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "../legal";

export const metadata: Metadata = { title: "Privacy", description: "What Loadline keeps about you, why, and for how long.", alternates: { canonical: "/privacy" } };
export default function Page() {
  return <Legal title="Privacy" lead="What Loadline keeps about you, why it keeps it and what you can ask for." updated="30 December 2026" parts={[
    ["keep", "What we keep", <><p>For each person with an account: name, work email, role, site, the emails they chose to get and the time they were last active. Passwords are kept only as a salted hash.</p><p>For each company: the records its people enter, such as rentals, stock, AGO, manifests, invoices and contractor contacts, and the files they upload.</p><p>For each change: who made it, when, and the value before and after.</p><p>If you write to us: your name, email, company and message.</p></>],
    ["why", "Why we keep it", <><p>To run the service your company uses, to show its people a true history of its records, and to answer you when you write.</p><p>We do not sell this information, show adverts or build profiles from it.</p></>],
    ["who", "Who can see it", <><p>People in your company, within the limits of their role. While you are signed in and working, colleagues can see that you are online and which page you are on. Contractors see only the emails your people choose to send them.</p><p>The people who run Loadline see your company, its people, when they were last active, how much is recorded and which emails were sent to whom. Their page does not show the records, files or the text of emails. What they change about your company or its people appears in its activity log. They also read what you send from the contact page.</p><p>Companies that host Loadline or deliver its email handle this information for us, and only to do that work.</p></>],
    ["cookies", "Cookies and this device", <><p>One cookie keeps you signed in. Others remember choices such as a narrow menu. There are no advertising or tracking cookies.</p><p>When you are signed in, the browser also keeps a copy of your records so you can work offline. Signing out removes it.</p></>],
    ["long", "How long we keep it", <><p>Company records are kept while the company uses Loadline. When a person is removed, their access ends and their name stays on the changes they made, because the history depends on it. When a company is deleted, its accounts, records, activity log and files are deleted with it.</p><p>Messages from the contact page are kept for 180 days.</p></>],
    ["rights", "What you can ask for", <><p>You can ask for a copy of the information about you, ask for a correction or ask for it to be deleted where the law allows. If your account belongs to a company, that company decides about its records, so ask there first.</p><p>Write to us on the <Link href="/contact">contact page</Link>.</p></>],
  ]} />;
}
