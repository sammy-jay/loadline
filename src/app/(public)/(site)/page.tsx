import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import overview from "../../../../public/landing/overview.webp";
import overviewPhone from "../../../../public/landing/overview-phone.webp";
import { Icon } from "@/components/icons";
import { SeaArt } from "@/components/scenes";
import { AREAS } from "@/lib/areas";
import { Explorer } from "./explorer";
import { MoneyDemo } from "./money-demo";
import { AgoMini, Counts, Crossing, Deck, LastWord, Signed, Start } from "./parts";
import { PriceCard } from "./price";
import { Questions } from "./questions";
import { COMMON } from "./help/questions";
import { PHONE_SHOTS, SHOTS } from "./shots";

export const metadata: Metadata = {
  title: { absolute: `${APP_NAME}, for the people who run oil field logistics` },
  description: "Hires, stock, AGO, backload and bills for oil fields and the companies that serve them. Both sides work from one agreed hire record.",
  alternates: { canonical: "/" },
};

function Moment({ time, title, text, children }: { time: string; title: string; text: string; children: ReactNode }) {
  return <li><time>{time}</time><div className="say"><h3>{title}</h3><p>{text}</p></div><div className="piece">{children}</div></li>;
}
const Pill = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`pill ${tone}`}>{children}</span>;

export default function Landing() {
  return <>
    <section className="hero">
      <div className="hero-say"><h1>Know what is on hire, what is in stock and what is on the boat.</h1><div><p>{APP_NAME} keeps hires, materials, AGO, backload and bills in one place. Operators stop paying for what they have finished with. Service companies bill every day they have earned.</p><Start /></div></div>
      <SeaArt className="hero-sea" deep />
      <div className="hero-shot"><Image src={overview} priority sizes="(max-width: 700px) 0px, 1180px" alt={`The ${APP_NAME} overview: a boat between the yard and the rig, ten things that need a decision, and the next two weeks.`} className="wide-shot" /><Image src={overviewPhone} sizes="(max-width: 700px) 300px, 0px" alt={`The ${APP_NAME} overview on a phone.`} className="tall-shot" /></div>
    </section>

    <section className="band" id="product">
      <div className="pair-head"><h2>Every part of the work, in the same place</h2><p className="lead">Pick one to see its real page. The figures belong to a sample company.</p></div>
      <Explorer items={AREAS.map(({ slug, name, icon, line, lead, alt }) => ({ slug, name, icon, line, lead, alt, shot: SHOTS[slug], phone: PHONE_SHOTS[slug] }))} />
    </section>

    <section className="band thin" id="sides"><div className="columns three">
      <div><h3>If you run a field</h3><p>See which hires ran past their date and what each extra day costs. Ask for off-hire in one step, and check every bill against your own days before you pay it.</p><Link className="more-about" href="/product/rentals">Hires and late days<Icon name="right" size={18} /></Link></div>
      <div><h3>If you provide equipment or services</h3><p>Know what is out and what is free. Get job tickets signed on site, and see the days and tickets nobody has billed yet.</p><Link className="more-about" href="/product/service">For service companies<Icon name="right" size={18} /></Link></div>
      <div><h3>If you work together</h3><p>Share the hire. Both sides agree the start, the standby days and the last day, so the invoice has nothing left to argue about.</p><Link className="more-about" href="/product/shared">The shared hire record<Icon name="right" size={18} /></Link></div>
    </div></section>

    <section className="band sky" id="day">
      <div className="pair-head"><h2>One day, and everyone sees the same thing</h2><p className="lead">Follow one load from the rig to the yard. Each step is recorded once, by the person doing it.</p></div>
      <ol className="day">
        <Moment time="08:05" title="The load is checked before it is lifted" text="Every unit has a number, a weight and a reason: waste, return, repair or off-hire. The deck plan and the total weight follow."><Deck /></Moment>
        <Moment time="09:32" title="One signature updates the stock" text="Signing the manifest takes the materials off the rig’s stock and sends worn parts to repair. Nobody types it twice."><Signed /></Moment>
        <Moment time="09:40" title="The boat sails, and the yard knows when to expect it" text="The yard sees what is coming, when it is due and what will change when it lands."><Crossing /></Moment>
        <Moment time="13:52" title="A count is taken with no signal" text="The change waits on the phone or laptop and is sent when the connection returns. If someone else changed the same stock, you choose which count to keep."><Counts /></Moment>
        <Moment time="18:02" title="The day ends with every litre of AGO in its place" text="Write down what the generator, the cranes, the trucks and the cleaning used. One sheet shows each service day by day, and the day you will reach your minimum."><AgoMini /></Moment>
      </ol>
    </section>

    <section className="band deep" id="money"><div className="two">
      <div><h2>Dollars and naira, without a second spreadsheet</h2><p className="lead">Bills stay in the currency they came in. Totals are combined at the rate you set, and every change of rate is in the log.</p><Link className="more-about" href="/product/bills">More about bills<Icon name="right" size={18} /></Link></div>
      <MoneyDemo />
    </div></section>

    <section className="band" id="start">
      <div className="pair-head"><h2>Start with the spreadsheet you already have</h2><p className="lead">Drop in your Excel file. {APP_NAME} matches the columns, points at the rows that look wrong and suggests a fix. If the result is not what you wanted, undo the import.</p></div>
      <div className="sheet-demo" role="region" aria-label="Rows that need a fix" tabIndex={0}><table><thead><tr><th>Row</th><th>Item</th><th>Problem</th><th>In your file</th><th>Fix</th><th><span className="sr">Who fixes it</span></th></tr></thead><tbody>
        {([["14", "Gate valve, 4 in", "Quantity must be a number", "six", "6", 1], ["22", "Safety harness", "This location does not exist", "Onne yrd", "Onne yard", 1], ["37", "Shaker screen", "31 November is not a real date", "31/11/2026", "", 0], ["88", "Lube oil, drums", "No minimum level", "Blank", "0", 1]] as [string, string, string, string, string, number][]).map(([row, item, bad, was, fix, hint]) => <tr key={row}><td>{row}</td><td><b>{item}</b></td><td>{bad}</td><td>{was}</td><td><span className="fake">{fix || " "}</span></td><td>{hint ? <Pill tone="blue">Suggested</Pill> : <Pill tone="yellow">Needs you</Pill>}</td></tr>)}
      </tbody></table></div>
    </section>

    <section className="band sky">
      <h2>Built so you can rely on the record</h2>
      <div className="columns three">
        <div><h3>People see what their job needs</h3><p>Six roles decide who can view, edit, sign or approve. Someone in the field never sees what a contractor is owed.</p></div>
        <div><h3>Every change keeps its history</h3><p>The activity log shows who changed what and when, with the value before and after. Nobody can edit or delete it from the app.</p></div>
        <div><h3>You hear about it early</h3><p>{APP_NAME} emails you when stock runs low, a hire is about to end or a bill is nearly due. Each person picks what they get.</p></div>
        <div><h3>Everyone sees the same figures</h3><p>Changes show on every open screen within moments. The top of the page shows which colleagues are online.</p></div>
        <div><h3>Two people can work at once</h3><p>If you both change the same thing, {APP_NAME} shows both values and asks. Nobody&rsquo;s entry disappears quietly.</p></div>
        <div><h3>A weak link does not stop work</h3><p>The main pages open from a copy on your phone or laptop, and field changes wait there until they can be sent.</p></div>
      </div>
      <Link className="more-about" href="/security">Access and security<Icon name="right" size={18} /></Link>
    </section>

    <section className="band" id="price"><div className="two">
      <div><h2>One price, however many people use it</h2><p className="lead">Invite the whole crew. The price is for the company, not for each person, and every page is in it. Pay by card, bank transfer or USSD from the Billing page.</p><Link className="more-about" href="/pricing">More about the price<Icon name="right" size={18} /></Link></div>
      <PriceCard />
    </div></section>

    <section className="band sky"><div className="two asked">
      <div><h2>Questions people ask first</h2><Link className="more-about" href="/help">All help and questions<Icon name="right" size={18} /></Link></div>
      <Questions list={COMMON} />
    </div></section>

    <LastWord />
  </>;
}
