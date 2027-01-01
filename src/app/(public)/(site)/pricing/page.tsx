import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import billing from "../../../../../public/landing/billing.webp";
import billingPhone from "../../../../../public/landing/billing-phone.webp";
import { Icon } from "@/components/icons";
import { AREAS } from "@/lib/areas";
import { money, plural } from "@/lib/format";
import { LastWord, PageHead } from "../parts";
import { PriceCard, publicPlan } from "../price";
import { Questions, type Question } from "../questions";

export const metadata: Metadata = { title: "Pricing", description: `One monthly price for your whole company, however many people and sites use ${APP_NAME}.`, alternates: { canonical: "/pricing" } };
export default async function Page() {
  const plan = await publicPlan(), price = money(plan.ngn, "NGN");
  const asked: Question[] = [
    { q: "Do I need a card to start?", a: <p>No. You set up your company and use everything for {plural(plan.trialDays, "day")}. We ask for payment only after that.</p> },
    { q: "How can we pay?", a: <p>With Paystack you can use a naira card, a bank transfer or USSD. Stripe takes cards from outside Nigeria. You can pay for 1, 3, 6 or 12 months at a time.</p> },
    { q: "Does it renew by itself?", a: <p>Only if you ask for it. When you pay for one month with a card, you can choose to renew every month. We write to you three days before each charge, and you can stop it at any time on the Billing page.</p> },
    { q: "What happens if we do not pay in time?", a: <p>Your team can work as usual for another {plural(plan.graceDays, "day")}. After that {APP_NAME} is read-only: everyone can still open and export your records, but nothing new can be recorded. It opens again the moment you pay, and nothing is deleted.</p> },
    { q: "Who in our company sees the bill?", a: <p>Only Super admins and Finance. They can pay, see past payments and download receipts. <Link href="/security">See all six roles</Link>.</p> },
    { q: "Do you keep our card number?", a: <p>No. You type it on the page of Paystack or Stripe, and it never reaches {APP_NAME}.</p> },
  ];
  return <>
    <PageHead title="One price for the whole company" lead={`${price} a month. Invite everyone on the rig, in the yard and in the office, and the price stays the same.`} view="128 0 300 216" />
    <section className="band"><div className="two">
      <div><h2>Nothing to count and nothing to upgrade</h2><p className="lead">There is one plan and it has everything. A quiet month and a busy one cost the same, and so do five people and fifty.</p><Link className="more-about" href="/contact">Ask us about it<Icon name="right" size={18} /></Link></div>
      <PriceCard />
    </div></section>
    <section className="band thin">
      <div className="pair-head"><h2>Pay from inside {APP_NAME}</h2><p className="lead">Open Billing in the menu, choose how many months and pay. The same page shows the day you are paid until, and keeps a receipt for each payment.</p></div>
      <div className="flat-phone phone-shot"><Image src={billingPhone} alt="The Billing page on a phone, with the months, the ways to pay and the amount." sizes="(max-width: 700px) 290px, 0px" /></div>
      <Image className="flat-shot wide-shot" src={billing} alt="The Billing page. The company is paid until 14 January 2027, and its last three payments are listed with their receipts." sizes="(max-width: 700px) 0px, (max-width: 1260px) 92vw, 1180px" />
    </section>
    <section className="band sky"><h2>All of this is in it</h2>
      <div className="columns three">{AREAS.map((a) => <div key={a.slug}><h3><Link href={`/product/${a.slug}`}>{a.name}</Link></h3><p>{a.line}</p></div>)}</div>
    </section>
    <section className="band"><div className="two asked"><div><h2>About paying</h2><Link className="more-about" href="/help">All help and questions<Icon name="right" size={18} /></Link></div><Questions list={asked} /></div></section>
    <LastWord title={`Try it for ${plural(plan.trialDays, "day")} first`} text="Setting up takes a few minutes and needs no card." />
  </>;
}
