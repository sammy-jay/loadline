import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import { APPROVAL, ACCESS, ROLES, approvalLabel, sectionName, type Section } from "@/lib/roles";
import { roleName } from "@/lib/sides";
import { RoleView } from "@/components/role-view";
import { LastWord, PageHead } from "../parts";

export const metadata: Metadata = { title: "Access and security", description: `Who can see and change what in ${APP_NAME}, how sign-in works and what is kept on each device.`, alternates: { canonical: "/security" } };
export default function Page() {
  return <>
    <PageHead title="Who can see it, who can change it, and what is kept" lead={`${APP_NAME} holds stock, money and signatures. This page says plainly how each is protected.`} />
    <section className="band">
      <div className="pair-head"><h2>Six roles</h2><p className="lead">Pick one when you invite someone, and change it any time. Every page and every change is checked on the server, not only hidden on the screen.</p></div>
      <RoleView />
      <div className="roles wide-only" role="region" aria-label="What each role can do" tabIndex={0}><table><thead><tr><th><span className="sr">Area</span></th>{ROLES.map((r) => <th key={r}>{roleName(r, "in")}</th>)}</tr></thead><tbody>
        {Object.entries(ACCESS).map(([area, by]) => <tr key={area}><th>{sectionName(area as Section, "in")}</th>{ROLES.map((r) => <td key={r} className={by[r].toLowerCase()}>{by[r]}</td>)}</tr>)}
        <tr><th>Approves payments up to</th>{ROLES.map((r) => <td key={r} className={APPROVAL[r] === null ? "none" : undefined}>{approvalLabel(r)}</td>)}</tr>
      </tbody></table></div>
    </section>
    <section className="band sky"><h2>Signing in</h2>
      <div className="columns three">
        <div><h3>Passwords are never stored</h3><p>Only a salted scrypt hash is kept, so nobody can read your password from the database. Passwords need at least 10 characters.</p></div>
        <div><h3>Guessing is slowed down</h3><p>Five wrong tries lock an address for 15 minutes. The third one shows up in your company&rsquo;s activity log, and Super admins can get an email about it.</p></div>
        <div><h3>Links work once</h3><p>An invitation lasts 7 days and a password link lasts one hour. Each can be used a single time.</p></div>
        <div><h3>Sessions end</h3><p>You are signed out after a day, or after 30 days if you ask to stay signed in. Choosing a new password signs out every device.</p></div>
        <div><h3>Leaving means leaving</h3><p>When you remove someone, their access stops at once. What they recorded stays in the history.</p></div>
        <div><h3>Companies are kept apart</h3><p>Every record belongs to one company, and every request is limited to the company of the person who is signed in.</p></div>
      </div>
    </section>
    <section className="band"><div className="two even">
      <div><h2>A history nobody can tidy up</h2></div>
      <div className="prose"><p>Each change is written to the activity log with the person, the time and the value before and after. The app has no way to edit or delete an entry, for any role.</p><p>Some changes can be put back, such as an off-hire date or an import. Putting one back adds a new entry and leaves the old one in place.</p><p>Changes that {APP_NAME} makes by itself, such as stock moving when a manifest is signed, are marked as automatic and name the signature that caused them.</p></div>
    </div></section>
    <section className="band"><div className="two even">
      <div><h2>Two people, one record</h2></div>
      <div className="prose"><p>Each change carries the value it was based on. If someone else has changed that value since, nothing is written until you have seen both and picked one.</p><p>A change that is cut off on its way is sent again, and the server recognises it, so it is never counted twice.</p></div>
    </div></section>
    <section className="band sky"><div className="two even">
      <div><h2>What we can see</h2></div>
      <div className="prose"><p>The people who run {APP_NAME} look after accounts from a page of their own, with a separate sign-in. It shows your company, its people, when they were last active and how much is recorded. It does not show your hires, stock, payments, files or the text of your emails.</p><p>They can send a new password link, choose another Super admin when yours has left, sign someone out, remove or restore access, and pause a company. Your activity log shows each of these.</p></div>
    </div></section>
    <section className="band"><div className="two even">
      <div><h2>Paying is kept apart</h2></div>
      <div className="prose"><p>Card details are typed on the page of Paystack or Stripe, never in {APP_NAME}. If you choose monthly renewal, we keep a code that only works for {APP_NAME}, and show you the card&rsquo;s last four digits.</p><p>A payment counts only after the provider itself has confirmed it, with the right amount and currency. Only Super admins and Finance can see the bill or pay it.</p></div>
    </div></section>
    <section className="band sky"><div className="two even">
      <div><h2>The copy on your device</h2></div>
      <div className="prose"><p>To work without a connection, {APP_NAME} keeps a copy of your records in the browser. It holds only what your role can see.</p><p>The copy is removed when you sign out, and it is never shown to the next person who signs in on that device. It is not encrypted by {APP_NAME}, so lock shared computers and sign out at the end of a shift.</p><p>You choose which sites and how many days are kept.</p></div>
    </div></section>
    <LastWord />
  </>;
}
