import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import type { ReactNode } from "react";
import { RigArt, SeaArt, Signature, VesselArt, YardArt } from "@/components/scenes";
import { getSession } from "@/lib/auth";

/** The two buttons that start every visit. They change once someone is signed in. */
export async function Start() {
  if (await getSession()) return <div className="ctas"><Link className="cta" href="/overview">Open {APP_NAME}</Link></div>;
  return <div className="ctas"><Link className="cta" href="/set-up">Set up your company</Link><Link className="cta ghost" href="/sign-in">Sign in</Link></div>;
}
export function PageHead({ title, lead, view, children }: { title: string; lead: string; view?: string; children?: ReactNode }) {
  return <section className="page-head"><div className="page-head-in"><div><h1>{title}</h1><p>{lead}</p>{children}</div>{view && <SeaArt className="head-art" view={view} />}</div></section>;
}
export async function LastWord({ title = "Put the whole field on one page", text = "Setting up asks for your company, your field and the currencies you pay in." }: { title?: string; text?: string }) {
  return <section className="last"><div><h2>{title}</h2><p className="lead">{text}</p><Start /></div><SeaArt className="last-sea" /></section>;
}

const UNITS: [string, string, string][] = [["TWU-3102", "Drill cuttings", "red"], ["TWU-3107", "Drill cuttings", "red"], ["TWU-3094", "Scrap steel", "red"], ["TWU-3126", "Casing, 14", ""], ["TWU-3081", "Pump liners", "slate"], ["TWU-3131", "Generator parts", "slate"], ["TWU-3115", "Welding sets", "yellow"], ["TWU-3120", "Gas racks", ""], ["KLU-0220", "Slings", "yellow"]];
export const Deck = () => <><div className="deck-mini">{UNITS.map(([no, what, tone], n) => <div key={no} className={`unit ${tone}`}><b>{n + 1}</b><span>{what}</span><small>{no}</small></div>)}</div><p className="foot-note">BL-0418, 9 units, 41.6 t</p></>;
export const Signed = () => <><div className="signed"><Signature name="Ebi Okoro" width={150} height={40} /><span>Signed by Ebi Okoro</span></div>
  <ul className="moves"><li><b>Casing, 14 joints</b><span>Left Okun Alpha</span><em>-14</em></li><li><b>Empty gas racks</b><span>Left Okun Alpha</span><em>-6</em></li><li><b>Worn mud pump liners</b><span>Sent for repair</span><em>-5</em></li></ul></>;
export const Crossing = () => <div className="crossing"><div className="water" /><div className="c-yard"><YardArt width={104} /></div><div className="c-boat"><div className="hero-boat"><VesselArt width={150} /></div></div><div className="c-rig"><RigArt width={100} /></div><span className="c-a">Onne yard<small>Due 17:30</small></span><span className="c-b">Okun Alpha<small>Left 09:40</small></span></div>;
export const Counts = () => <div className="choices"><div><span><b>Ebi Okoro, offline</b>Counted by hand on the main deck</span><strong>50 m</strong></div><div><span><b>Sola Hart, online</b>Issued 5 m to the crane crew</span><strong>47 m</strong></div><div className="on"><span><b>Ask for a new count</b>Sends a task to Ebi Okoro</span><strong>Recount</strong></div></div>;
export const SameThing = () => <div className="choices"><div className="on"><span><b>Yours</b>Off-hire date, changed just now</span><strong>12 Jan</strong></div><div><span><b>Dayo Finch</b>Off-hire date, saved a minute ago</span><strong>8 Jan</strong></div></div>;
export const AgoMini = () => <div className="ago-mini"><table><thead><tr><th>Day</th><th>Generator</th><th>Cranes</th><th>Trucks</th><th>Cleaning</th></tr></thead><tbody>
  {[["26 Dec", "6,810", "390", "120", ""], ["27 Dec", "6,930", "310", "190", "30"], ["Today", "3,200", "200", "50", "30"]].map((r) => <tr key={r[0]}>{r.map((v, n) => (n ? <td key={n}>{v}</td> : <th key={n}>{v}</th>))}</tr>)}</tbody></table><p><span>Left in the tanks</span><b>58,100 L</b></p></div>;
