import type { Metadata } from "next";
import Image from "next/image";
import overview from "../../../public/landing/overview.png";
import overviewPhone from "../../../public/landing/overview-phone.png";
import Link from "next/link";
import type { ReactNode } from "react";
import "../landing.css";
import { Icon, Mark, type IconName } from "@/components/icons";
import { RigArt, SeaArt, Signature, VesselArt, YardArt } from "@/components/scenes";
import { getSession } from "@/lib/auth";
import { ACCESS, ROLES } from "@/lib/roles";
import { MoneyDemo } from "./money-demo";

export const metadata: Metadata = {
  title: { absolute: "Loadline, for the people who run oil field logistics" },
  description: "Rentals, stock, AGO, backload and contractor bills for an oil field, kept in one place. Works offshore without a connection.",
  openGraph: { title: "Loadline", description: "Know what is on hire, what is in stock and what is on the boat.", type: "website" },
};

const UNITS: [string, string, string][] = [["TWU-3102", "Drill cuttings", "red"], ["TWU-3107", "Drill cuttings", "red"], ["TWU-3094", "Scrap steel", "red"], ["TWU-3126", "Casing, 14", ""], ["TWU-3081", "Pump liners", "slate"], ["TWU-3131", "Generator parts", "slate"], ["TWU-3115", "Welding sets", "yellow"], ["TWU-3120", "Gas racks", ""], ["KLU-0220", "Slings", "yellow"]];

function Moment({ time, title, text, children }: { time: string; title: string; text: string; children: ReactNode }) {
  return <li><time>{time}</time><div className="say"><h3>{title}</h3><p>{text}</p></div><div className="piece">{children}</div></li>;
}
const Pill = ({ tone, children }: { tone: string; children: ReactNode }) => <span className={`pill ${tone}`}>{children}</span>;

export default async function Landing() {
  const session = await getSession();
  const start = session ? <Link className="cta" href="/overview">Open Loadline</Link> : <Link className="cta" href="/set-up">Set up your company</Link>;
  const second = session ? null : <Link className="cta ghost" href="/sign-in">{process.env.DEMO_DATA ? "Try the sample company" : "Sign in"}</Link>;
  return (
    <div className="land">
      <header className="land-top"><Link href="/" className="door-brand"><Mark size={22} />Loadline</Link><nav aria-label="Page"><a href="#day">A day on the field</a><a href="#money">Money</a><a href="#offshore">Offshore</a><a href="#start">Getting started</a></nav><Link className="cta small ghost" href={session ? "/overview" : "/sign-in"}>{session ? "Open Loadline" : "Sign in"}</Link></header>
      <main>
        <section className="hero">
          <div className="hero-say"><h1>Know what is on hire, what is in stock and what is on the boat.</h1><p>Loadline keeps an oil field&rsquo;s rentals, materials, AGO, backload and contractor bills in one place, from the shore base to the rig.</p><div className="ctas">{start}{second}</div></div>
          <SeaArt className="hero-sea" />
          <div className="hero-shot"><Image src={overview} priority sizes="(max-width: 700px) 0px, 1160px" alt="The Loadline overview: a boat between the yard and the rig, nine things that need a decision, and the next two weeks." className="wide-shot" /><Image src={overviewPhone} sizes="(max-width: 700px) 320px, 0px" alt="The Loadline overview on a phone." className="tall-shot" /></div>
        </section>

        <section className="band" id="day">
          <h2>One day, and everyone sees the same thing</h2>
          <p className="lead">Follow one load from the rig to the yard. Each step is recorded once, by the person doing it.</p>
          <ol className="day">
            <Moment time="08:05" title="The load is checked before it is lifted" text="Every unit has a number, a weight and a reason: waste, return, repair or off-hire. The manifest prints itself.">
              <div className="deck-mini">{UNITS.map(([no, what, tone], n) => <div key={no} className={`unit ${tone}`}><b>{n + 1}</b><span>{what}</span><small>{no}</small></div>)}</div>
              <p className="foot-note">BL-0418, 9 units, 41.6 t</p>
            </Moment>
            <Moment time="09:32" title="One signature updates the stock" text="Signing the manifest takes the materials off the rig&rsquo;s stock and sends worn parts to repair. Nobody types it twice.">
              <div className="signed"><Signature name="Ebi Okoro" width={150} height={40} /><span>Signed by Ebi Okoro</span></div>
              <ul className="moves"><li><b>Casing, 14 joints</b><span>Left Okun Alpha</span><em>-14</em></li><li><b>Empty gas racks</b><span>Left Okun Alpha</span><em>-6</em></li><li><b>Worn mud pump liners</b><span>Sent for repair</span><em>-5</em></li></ul>
            </Moment>
            <Moment time="09:40" title="The boat sails, and the yard knows when to expect it" text="The yard sees what is coming, when it is due and what will change when it lands.">
              <div className="crossing"><div className="water" /><div className="c-yard"><YardArt width={104} /></div><div className="c-boat"><VesselArt width={150} /></div><div className="c-rig"><RigArt width={100} /></div><span className="c-a">Onne yard<small>Due 17:30</small></span><span className="c-b">Okun Alpha<small>Left 09:40</small></span></div>
            </Moment>
            <Moment time="13:52" title="A count is taken with no signal" text="The change waits on the computer and is sent when the connection returns. If someone else changed the same stock, you choose which count to keep.">
              <div className="choices"><div><span><b>Ebi Okoro, offline</b>Counted by hand on the main deck</span><strong>50 m</strong></div><div><span><b>Sola Hart, online</b>Issued 5 m to the crane crew</span><strong>47 m</strong></div><div className="on"><span><b>Ask for a new count</b>Sends a task to Ebi Okoro</span><strong>Recount</strong></div></div>
            </Moment>
            <Moment time="18:02" title="The day ends with every litre of AGO in its place" text="Write down what the generator, the cranes, the trucks and the cleaning used. One sheet shows each service day by day, and the day you will reach your minimum.">
              <div className="ago-mini"><table><thead><tr><th>Day</th><th>Generator</th><th>Cranes</th><th>Trucks</th><th>Cleaning</th></tr></thead><tbody>
                {[["26 Dec", "6,810", "390", "120", ""], ["27 Dec", "6,930", "310", "190", "30"], ["Today", "3,200", "200", "50", "30"]].map((r) => <tr key={r[0]}>{r.map((v, n) => (n ? <td key={n}>{v}</td> : <th key={n}>{v}</th>))}</tr>)}</tbody></table><p><span>Left in the tanks</span><b>58,100 L</b></p></div>
            </Moment>
          </ol>
        </section>

        <section className="band deep" id="money"><div className="two">
          <div><h2>Dollars and naira, without a second spreadsheet</h2><p className="lead">Bills stay in the currency they came in. Totals are combined at the rate you set, and every change of rate is in the log. A crane that stays past its off-hire date shows what each extra day has cost.</p></div>
          <MoneyDemo />
        </div></section>

        <section className="band" id="offshore"><div className="two even">
          <div><h2>It keeps working when the link does not</h2><p className="lead">Open it once with a connection and a copy stays on that computer.</p></div>
          <div className="lists"><div><h3>Works without a connection</h3><ul>{["Search everything saved on the computer", "Add, count and issue stock", "Record AGO received and used", "Check backload", "Add photos and waybills"].map((x) => <li key={x}><Icon name="check" size={18} />{x}</li>)}</ul></div>
            <div><h3>Waits for one</h3><ul className="off">{["Payments and approvals", "The exchange rate", "Inviting people", "Importing from Excel", "Emails and reminders"].map((x) => <li key={x}><Icon name="offline" size={18} />{x}</li>)}</ul></div></div>
        </div></section>

        <section className="band sky" id="start">
          <h2>Start with the spreadsheet you already have</h2>
          <p className="lead">Drop in your Excel file. Loadline matches the columns, points at the rows that look wrong and suggests a fix. If the result is not what you wanted, undo the whole import.</p>
          <div className="sheet-demo" role="region" aria-label="Rows that need a fix" tabIndex={0}><table><thead><tr><th>Row</th><th>Item</th><th>Problem</th><th>In your file</th><th>Fix</th><th /></tr></thead><tbody>
            {([["14", "Gate valve, 4 in", "Quantity must be a number", "six", "6", 1], ["22", "Safety harness", "This location does not exist", "Onne yrd", "Onne yard", 1], ["37", "Shaker screen", "31 November is not a real date", "31/11/2026", "", 0], ["88", "Lube oil, drums", "No minimum level", "Blank", "0", 1]] as [string, string, string, string, string, number][]).map(([row, item, bad, was, fix, hint]) => <tr key={row}><td>{row}</td><td><b>{item}</b></td><td>{bad}</td><td>{was}</td><td><span className="fake">{fix || " "}</span></td><td>{hint ? <Pill tone="blue">Suggested</Pill> : <Pill tone="yellow">Needs you</Pill>}</td></tr>)}
          </tbody></table></div>
        </section>

        <section className="band">
          <h2>People see what their job needs</h2>
          <p className="lead">Pick a role when you invite someone. Nothing in the activity log can be edited or deleted.</p>
          <div className="roles" role="region" aria-label="What each role can do" tabIndex={0}><table><thead><tr><th />{ROLES.map((r) => <th key={r}>{r}</th>)}</tr></thead><tbody>{Object.entries(ACCESS).map(([area, by]) => <tr key={area}><th>{area}</th>{ROLES.map((r) => <td key={r} className={by[r].toLowerCase()}>{by[r]}</td>)}</tr>)}</tbody></table></div>
        </section>

        <section className="band last"><div><h2>Put the whole field on one page</h2><p className="lead">Setting up asks for your company, your field and the currencies you pay in.</p><div className="ctas">{start}{second}</div></div><SeaArt className="last-sea" /></section>
      </main>
      <footer className="land-foot"><span className="door-brand"><Mark size={18} />Loadline</span><nav aria-label="Footer">{([["#day", "A day on the field", "ship"], ["#money", "Money", "receipt"], ["#offshore", "Offshore", "offline"], ["#start", "Getting started", "sheet"]] as [string, string, IconName][]).map(([h, t]) => <a key={h} href={h}>{t}</a>)}<Link href="/sign-in">Sign in</Link></nav><p>The companies, people and figures on this page are samples.</p></footer>
    </div>
  );
}
