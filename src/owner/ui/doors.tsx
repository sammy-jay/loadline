"use client";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { Mark } from "@/components/icons";
import { Field } from "@/components/ui";
import { ownerForgot, ownerSignIn, ownerStart } from "../doors";

/** The owner's door looks different from a company's on purpose, so nobody types one password into the other. */
export const Door = ({ children }: { children: ReactNode }) => <main className="own-door"><div className="own-card"><div className="own-brand"><span className="logo"><Mark /></span><span><b>Loadline</b><span className="s">Owner</span></span></div>{children}</div></main>;
const Go = ({ busy, children }: { busy: boolean; children: string }) => <button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : children}</button>;
const Head = ({ h, p }: { h: string; p: string }) => <div><h1 className="door-h">{h}</h1><p className="m">{p}</p></div>;
const Wrong = ({ text }: { text?: string }) => (text ? <p className="error" role="alert">{text}</p> : null);
function Secret({ label = "Password", ...rest }: { label?: string; autoComplete: string; placeholder: string; autoFocus?: boolean }) {
  const [seen, see] = useState(false);
  return <div className="field"><label htmlFor="password">{label}</label><span className="secret"><input id="password" name="password" type={seen ? "text" : "password"} className="input" {...rest} /><button type="button" aria-pressed={seen} aria-label={seen ? "Hide the password" : "Show the password"} onClick={() => see(!seen)}>{seen ? "Hide" : "Show"}</button></span></div>;
}
export function OwnerSignIn() {
  const [s, act, busy] = useActionState(ownerSignIn, {});
  return <form action={act} className="door-grid" noValidate>
    <Head h="Owner sign in" p="For the people who run Loadline." />
    <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={s.values?.email ?? ""} key={s.values?.email} /><Secret autoComplete="current-password" placeholder="Your owner password" />
    <div className="door-row"><label className="check"><input type="checkbox" name="keep" />Keep me signed in</label><Link href="/owner/forgot">Forgot password</Link></div>
    <Wrong text={s.error} /><Go busy={busy}>Sign in</Go>
    <p className="m">Working at a company? <Link href="/sign-in">Sign in here</Link></p>
  </form>;
}
export function OwnerForgot() {
  const [s, act, busy] = useActionState(ownerForgot, {});
  return <form action={act} className="door-grid" noValidate>
    <Head h="Choose a new password" p="We send a link to your email." />
    {s.done ? <p className="note" role="status">{s.done}</p> : <><Field label="Email" name="email" type="email" autoComplete="username" defaultValue={s.values?.email ?? ""} /><Wrong text={s.error} /><Go busy={busy}>Send the link</Go></>}
    <p className="m">Or run this on the server, with your own address. It prints a link.</p><code className="own-code">npm run owner -- you@example.com</code>
    <p className="m"><Link href="/owner/sign-in">Back to sign in</Link></p>
  </form>;
}
export function OwnerStart({ token, link }: { token: string; link: { fresh: boolean; name: string; email: string } }) {
  const [s, act, busy] = useActionState(ownerStart.bind(null, token), {});
  return <form action={act} className="door-grid" noValidate>
    <Head h={link.fresh ? "Create your owner account" : "Choose a new password"} p={link.fresh ? "It opens the dashboard for every company on Loadline." : `For ${link.name}.`} />
    {link.fresh && <Field label="Your name" name="name" autoComplete="name" defaultValue={s.values?.name ?? link.name} />}
    {link.email ? <Field label="Email" value={link.email} readOnly autoComplete="username" style={{ background: "#f7fafc" }} /> : <Field label="Email" name="email" type="email" autoComplete="username" defaultValue={s.values?.email ?? ""} />}
    <Secret autoComplete="new-password" placeholder="At least 12 characters" />
    <Wrong text={s.error} /><Go busy={busy}>{link.fresh ? "Create account" : "Save and sign in"}</Go>
  </form>;
}
