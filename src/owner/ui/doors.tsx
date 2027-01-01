"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { Mark } from "@/components/icons";
import { SecondStep } from "@/components/second";
import { Field } from "@/components/ui";
import { ownerCode, ownerForgot, ownerSignIn, ownerStart } from "../doors";

/** The owner's door looks different from a company's on purpose, so nobody types one password into the other. */
export const Door = ({ wide, children }: { wide?: boolean; children: ReactNode }) => <main className="own-door"><div className={`own-card${wide ? " wide" : ""}`}><div className="own-brand"><span className="logo"><Mark /></span><span><b>{APP_NAME}</b><span className="s">Owner</span></span></div>{children}</div></main>;
const Go = ({ busy, children }: { busy: boolean; children: string }) => <button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : children}</button>;
const Head = ({ h, p }: { h: string; p: string }) => <div><h1 className="door-h">{h}</h1><p className="m">{p}</p></div>;
const Wrong = ({ text }: { text?: string }) => (text ? <p className="error" role="alert">{text}</p> : null);
function Secret({ label = "Password", ...rest }: { label?: string; autoComplete: string; placeholder: string; autoFocus?: boolean }) {
  const [seen, see] = useState(false);
  return <div className="field"><label htmlFor="password">{label}</label><span className="secret"><input id="password" name="password" type={seen ? "text" : "password"} className="input" {...rest} /><button type="button" aria-pressed={seen} aria-label={seen ? "Hide the password" : "Show the password"} onClick={() => see(!seen)}>{seen ? "Hide" : "Show"}</button></span></div>;
}
export function OwnerSignIn() {
  const [s, act, busy] = useActionState(ownerSignIn, {}), [keep, setKeep] = useState(false);
  if (s.ticket) return <Code key={s.ticket} ticket={s.ticket} keep={keep} />;
  return <form action={act} className="door-grid" noValidate>
    <Head h="Owner sign in" p={`For the people who run ${APP_NAME}.`} />
    <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={s.values?.email ?? ""} key={s.values?.email} /><Secret autoComplete="current-password" placeholder="Your owner password" />
    <div className="door-row"><label className="check"><input type="checkbox" name="keep" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Keep me signed in</label><Link href="/owner/forgot">Forgot password</Link></div>
    <Wrong text={s.error} /><Go busy={busy}>Sign in</Go>
    <p className="m">Working at a company? <Link href="/sign-in">Sign in here</Link></p>
  </form>;
}
function Code({ ticket, keep }: { ticket: string; keep: boolean }) {
  const [s, act, busy] = useActionState(ownerCode.bind(null, ticket), {});
  return <form action={act} className="door-grid" noValidate>
    <Head h="One more step" p="Type the six digits your authenticator app shows for the owner account." />
    {keep && <input type="hidden" name="keep" value="on" />}
    <Field label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123 456" autoFocus /><Wrong text={s.error} /><Go busy={busy}>Sign in</Go>
    <p className="m">No phone at hand? Type one of your spare codes. Each one works once.</p>
    <p className="m"><a href="/owner/sign-in">Start again</a></p>
  </form>;
}
/** Turning the second step on, before anything else can be opened. */
export const OwnerMust = () => <SecondStep on={false} api="/owner/api/second" onChange={(on) => on && window.location.assign("/owner")} />;
export function OwnerForgot() {
  const [s, act, busy] = useActionState(ownerForgot, {});
  return <form action={act} className="door-grid" noValidate>
    <Head h="Choose a new password" p="We send a link to your email." />
    {s.done ? <p className="note" role="status">{s.done}</p> : <><Field label="Email" name="email" type="email" autoComplete="username" defaultValue={s.values?.email ?? ""} /><Wrong text={s.error} /><Go busy={busy}>Send the link</Go></>}
    <p className="m">Or run this on the server, with your own address. It prints a link.</p><code className="own-code">npm run owner -- you@example.com</code>
    <p className="m"><Link href="/owner/sign-in">Back to sign in</Link></p>
  </form>;
}
export function OwnerStart({ token, link }: { token: string; link: { fresh: boolean; name: string; email: string; newPhone: boolean } }) {
  const [s, act, busy] = useActionState(ownerStart.bind(null, token), {});
  return <form action={act} className="door-grid" noValidate>
    <Head h={link.fresh ? "Create your owner account" : "Choose a new password"} p={link.fresh ? `It opens the dashboard for every company on ${APP_NAME}.` : link.newPhone ? `For ${link.name}. You then connect your new phone.` : `For ${link.name}.`} />
    {link.fresh && <Field label="Your name" name="name" autoComplete="name" defaultValue={s.values?.name ?? link.name} />}
    {link.email ? <Field label="Email" value={link.email} readOnly autoComplete="username" style={{ background: "#f7fafc" }} /> : <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={s.values?.email ?? ""} />}
    <Secret autoComplete="new-password" placeholder="At least 12 characters" />
    <Wrong text={s.error} /><Go busy={busy}>{link.fresh ? "Create account" : "Save and sign in"}</Go>
  </form>;
}
