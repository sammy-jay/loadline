import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "../legal";

export const metadata: Metadata = { title: "Terms of use", description: "The rules for using Loadline.", alternates: { canonical: "/terms" } };
export default function Page() {
  return <Legal title="Terms of use" lead="The rules for using Loadline, in plain words." updated="30 December 2026" parts={[
    ["account", "Your account", <><p>The person who sets up a company becomes its first Super admin and confirms they may do so for that company. Super admins decide who joins and what each person can do.</p><p>Keep your password to yourself. What is done with your account is recorded in your name.</p></>],
    ["records", "Your records", <><p>The records and files your company enters belong to your company. We use them only to provide Loadline to you.</p><p>You are responsible for having the right to enter them, and for their accuracy.</p></>],
    ["paying", "Paying", <><p>Loadline costs one monthly price for each company, shown on the <Link href="/pricing">pricing page</Link>. A new company starts with free days. You pay in advance, for one or more months.</p><p>A payment renews by itself only if the person who paid agreed to that. They can stop it at any time on the Billing page, and what is already paid for stays open until it ends.</p><p>If a payment is late, you can work as usual for some days. After that Loadline is read-only until it is paid. We do not delete your records because of a late payment.</p><p>We tell you by email before a higher price is charged. What you already paid for keeps its price. If something went wrong with a payment, <Link href="/contact">write to us</Link> and we will put it right.</p></>],
    ["use", "Fair use", <><p>Do not try to reach another company&rsquo;s records, disturb the service, upload harmful files or use Loadline to break the law.</p></>],
    ["rely", "What to rely on", <><p>Loadline helps you keep records. It does not replace lifting plans, tank measurements, safety checks, permits or your accounts. Check important figures against the source before you act on them.</p><p>Forecasts, such as the day a tank reaches its minimum, are estimates from recent use.</p></>],
    ["service", "The service", <><p>We work to keep Loadline running and your records safe, but we cannot promise it will never stop or never contain a mistake. We may change or improve it.</p></>],
    ["end", "Ending", <><p>You can stop using Loadline at any time. Export what you need first from Reports. We may close an account that breaks these terms, and will say why.</p></>],
    ["ask", "Questions", <p>Write to us on the <Link href="/contact">contact page</Link>.</p>],
  ]} />;
}
