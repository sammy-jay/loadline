import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Link from "next/link";
import { Legal } from "../legal";

export const metadata: Metadata = { title: "Terms of use", description: `The rules for using ${APP_NAME}.`, alternates: { canonical: "/terms" } };
export default function Page() {
  return <Legal title="Terms of use" lead={`The rules for using ${APP_NAME}, in plain words.`} updated="1 January 2027" parts={[
    ["account", "Your account", <><p>The person who sets up a company becomes its first Super admin and confirms they may do so for that company. Super admins decide who joins and what each person can do.</p><p>Keep your password to yourself. What is done with your account is recorded in your name.</p></>],
    ["records", "Your records", <><p>The records and files your company enters belong to your company. We use them only to provide {APP_NAME} to you.</p><p>You are responsible for having the right to enter them, and for their accuracy.</p></>],
    ["paying", "Paying", <><p>{APP_NAME} costs one monthly price for each company, shown on the <Link href="/pricing">pricing page</Link>. A new company starts with free days. You pay in advance, for one or more months.</p><p>A payment renews by itself only if the person who paid agreed to that. They can stop it at any time on the Billing page, and what is already paid for stays open until it ends.</p><p>If a payment is late, you can work as usual for some days. After that {APP_NAME} is read-only until it is paid. We do not delete your records because of a late payment.</p><p>We tell you by email before a higher price is charged. What you already paid for keeps its price. If something went wrong with a payment, <Link href="/contact">write to us</Link> and we will put it right.</p></>],
    ["sharing", "Sharing with another company", <><p>A shared hire is a record of what both companies agreed on in {APP_NAME}. It does not replace your contract. A change to a shared hire counts only after the other side accepts it.</p></>],
    ["use", "Fair use", <><p>Do not try to reach another company&rsquo;s records, disturb the service, upload harmful files or use {APP_NAME} to break the law.</p></>],
    ["rely", "What to rely on", <><p>{APP_NAME} helps you keep records. It does not replace lifting plans, tank measurements, safety checks, permits or your accounts. Check important figures against the source before you act on them.</p><p>The assistant can read a paper wrong. It never saves, sends or approves anything, so check what it filled in before you do.</p><p>Savings on the Savings page are estimates until a hire is ended or a bill is corrected. Forecasts, such as the day a tank reaches its minimum, are estimates from recent use.</p></>],
    ["service", "The service", <><p>We work to keep {APP_NAME} running and your records safe, but we cannot promise it will never stop or never contain a mistake. We may change or improve it.</p></>],
    ["end", "Ending", <><p>You can stop using {APP_NAME} at any time. Download everything first from Settings. We may close an account that breaks these terms, and will say why.</p></>],
    ["ask", "Questions", <p>Write to us on the <Link href="/contact">contact page</Link>.</p>],
  ]} />;
}
