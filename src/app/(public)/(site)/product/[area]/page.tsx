import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "@/components/icons";
import { AREAS, areaOf } from "@/lib/areas";
import { ACCESS, ROLES, type Level } from "@/lib/roles";
import { roleName } from "@/lib/sides";
import agoTime from "../../../../../../public/landing/ago-time.webp";
import agoTimePhone from "../../../../../../public/landing/ago-time-phone.webp";
import { MoneyDemo } from "../../money-demo";
import { AgoMini, Counts, Crossing, Deck, LastWord, PageHead, SameThing, Signed, Start } from "../../parts";
import { PHONE_SHOTS, SHOTS } from "../../shots";

type Props = { params: Promise<{ area: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = areaOf((await params).area);
  return a ? { title: a.name, description: a.lead, alternates: { canonical: `/product/${a.slug}` } } : {};
}

/** One closer look for each part, drawn with the same pieces as the front page. */
const CLOSER: Record<string, { title: string; text: string; piece: ReactNode }> = {
  shared: {
    title: "Two dates become one", text: "The operator says the crane was finished on 20 December. The owner says 22 December, and why. They settle it on the record, and both books show the same days.",
    piece: <ul className="sent subjects"><li><b>Marlin Ridge Energy: off-hire on 20 December</b><span>Asked on 20 December, 16:40</span></li><li><b>Kestrel Lifting: 22 December</b><span>&ldquo;It was still lifting casing on the 21st&rdquo;</span></li><li><b>Agreed: 22 December, 83 days, $120,350</b><span>Both companies see the same figure</span></li></ul>,
  },
  service: {
    title: "From the work to the money", text: "Each step starts from the one before, so nobody types the same thing twice and every amount can be traced back to a signature.",
    piece: <ul className="sent"><li><b>Quote accepted</b><span>By the client, from a link</span><em>1</em></li><li><b>On hire, with agreed days</b><span>Standby and rate changes included</span><em>2</em></li><li><b>Job ticket signed</b><span>On the phone, at the site</span><em>3</em></li><li><b>Invoice sent and paid</b><span>With reminders when it is late</span><em>4</em></li></ul>,
  },
  rentals: {
    title: "A crane 10 days over, in one line", text: "The plan said 20 December. The crane is still on site, so each day adds its full rate. That sum is the first thing you see when you open the item.",
    piece: <div className="overrun"><div><span>Crawler crane, 80 t</span><b>$1,450 a day</b></div><div className="over-bar"><i style={{ flex: 81 }} /><i className="red" style={{ flex: 10 }} /></div><div><span>1 Oct</span><span>Off-hire 20 Dec</span></div><p><span>Spent past off-hire</span><strong>$14,500</strong></p></div>,
  },
  inventory: { title: "Two people, one shelf, no argument", text: `A count taken offshore can arrive after someone else has issued stock. ${APP_NAME} shows both numbers side by side and waits for a person to decide.`, piece: <Counts /> },
  ago: { title: "End the day with a full sheet", text: "The totals and the litres left in the tanks follow as you type. Download the month to Excel and its totals still calculate.", piece: <AgoMini /> },
  backload: { title: "The stock moves when the boat does", text: "Once the load is signed, casing and gas racks leave the rig’s stock and worn liners go to repair. When the yard receives it, the returns join the yard’s stock.", piece: <Signed /> },
  bills: { title: "The same bills, three ways", text: "Switch between the currency on the bill, dollars and naira. The amounts on record never change, only how they are shown.", piece: <MoneyDemo /> },
  reports: {
    title: "On time, without anyone remembering", text: `Set a report once. ${APP_NAME} makes it from the records at that moment and emails it to the people on the list.`,
    piece: <ul className="sent"><li><b>Hires and late cost</b><span>Every Monday, 07:00</span><em>PDF</em></li><li><b>AGO use by service</b><span>Every day, 18:30</span><em>Excel</em></li><li><b>Monthly operations</b><span>First of the month, 07:00</span><em>PDF</em></li></ul>,
  },
  together: {
    title: "The subject line already tells you", text: "Each email says what happened, where, and what to do about it, with a button that opens the record. Several at once arrive as one email.",
    piece: <ul className="sent subjects"><li><b>Low stock at Okun Alpha: Shaker screens</b><span>2 on hand, the minimum is 4</span></li><li><b>Crawler crane, 80 t ends in 3 days</b><span>Extend it or ask for off-hire</span></li><li><b>AGO at Okun Alpha reaches its minimum in 2 days</b><span>About 7,500 L used a day</span></li></ul>,
  },
  offline: {
    title: "What works offshore, and what waits", text: "Money, access and imports need a connection, because other people act on them straight away.",
    piece: <div className="lists"><div><h3>Works without a connection</h3><ul>{["Search what is saved", "Add, count and issue stock", "Record AGO in and out", "Check a backload", "Add photos and waybills"].map((x) => <li key={x}><Icon name="check" size={18} />{x}</li>)}</ul></div>
      <div><h3>Waits for one</h3><ul className="off">{["Payments and approvals", "The exchange rate", "Inviting people", "Importing from Excel", "Emails and reminders"].map((x) => <li key={x}><Icon name="offline" size={18} />{x}</li>)}</ul></div></div>,
  },
};
const SAYS: Record<Level, string> = { None: "No access", View: "Can look", Sign: "Can sign", Edit: "Can edit", Full: "Full control" };

export default async function Page({ params }: Props) {
  const a = areaOf((await params).area);
  if (!a) notFound();
  const closer = CLOSER[a.slug], n = AREAS.indexOf(a), next = AREAS[(n + 1) % AREAS.length], side = a.slug === "service" ? "out" : "in";
  return <>
    <PageHead title={a.title} lead={a.lead} view={a.view}><Start /></PageHead>
    <div className="page-shot"><Image src={SHOTS[a.slug]} alt={a.alt} priority sizes="(max-width: 700px) 0px, (max-width: 1260px) 92vw, 1180px" className="wide-shot" /><Image src={PHONE_SHOTS[a.slug]} alt={`${a.name} in ${APP_NAME}, on a phone.`} priority sizes="(max-width: 700px) 300px, 0px" className="phone-shot" /></div>
    <section className="band"><h2 className="sr">What it does</h2>
      <div className="columns three">{a.points.map(([title, text]) => <div key={title}><h3>{title}</h3><p>{text}</p></div>)}</div>
    </section>
    <section className={`band ${a.slug === "bills" ? "deep" : "sky"}`}><div className="two">
      <div><h2>{closer.title}</h2><p className="lead">{closer.text}</p></div>
      {a.slug === "bills" ? closer.piece : <div className="piece on-sky">{closer.piece}</div>}
    </div></section>
    {a.slug === "ago" && <section className="band"><div className="pair-head"><h2>Watch how use rises and falls</h2><p className="lead">Pick a service to see only its litres. The line marks the average day.</p></div><div className="flat-phone phone-shot"><Image src={agoTimePhone} alt="Daily AGO use for December as bars, on a phone." sizes="(max-width: 700px) 290px, 0px" /></div><Image className="flat-shot wide-shot" src={agoTime} alt="Daily AGO use for December as bars, with small charts for each service below." sizes="(max-width: 700px) 0px, (max-width: 1260px) 92vw, 1180px" /></section>}
    {a.slug === "backload" && <section className="band"><div className="two"><div><h2>Units, weights and the deck they sit on</h2><p className="lead">The colour shows why a unit is going back: red for waste, blue for a return, grey for repair and yellow for off-hire.</p></div><div className="piece"><Deck /></div></div><div className="two flip"><div className="piece"><Crossing /></div><div><h2>The yard knows before the boat lands</h2><p className="lead">The arrival time and the contents are on the yard&rsquo;s overview as soon as the load is signed.</p></div></div></section>}
    {a.slug === "together" && <section className="band"><div className="two flip"><div className="piece"><SameThing /></div><div><h2>Two people, one record, nothing lost</h2><p className="lead">If a colleague saves first, your screen says so before your change goes in. You see both values and pick one. The activity log keeps the one that was replaced.</p></div></div></section>}
    {a.section && <section className="band thin"><h2>Who can do what</h2><p className="lead">You pick a role for each person. This is what each one can do here.</p>
      <dl className="who">{ROLES.map((r) => { const l = ACCESS[a.section!][r]; return <div key={r}><dt>{roleName(r, side)}</dt><dd className={l.toLowerCase()}>{SAYS[l]}</dd></div>; })}</dl></section>}
    <Link className="next-up" href={`/product/${next.slug}`}><span>Next</span><b>{next.name}</b><Icon name="right" size={26} /></Link>
    <LastWord />
  </>;
}
