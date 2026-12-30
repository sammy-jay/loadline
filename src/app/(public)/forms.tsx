"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { choosePassword, forgot, setUp, signIn, type FormState } from "@/actions/auth";
import { Field } from "@/components/ui";

const Go = ({ busy, children }: { busy: boolean; children: string }) => <button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : children}</button>;
const Wrong = ({ s }: { s: FormState }) => (s.error ? <p className="error" role="alert">{s.error}</p> : null);
/** A password box people can look into, so a typing mistake is easy to find. */
function Secret({ label = "Password", ...rest }: { label?: string; autoComplete: string; placeholder: string; autoFocus?: boolean }) {
  const [seen, see] = useState(false);
  return <div className="field"><label htmlFor="password">{label}</label><span className="secret"><input id="password" name="password" type={seen ? "text" : "password"} className="input" {...rest} /><button type="button" aria-pressed={seen} aria-label={seen ? "Hide the password" : "Show the password"} onClick={() => see(!seen)}>{seen ? "Hide" : "Show"}</button></span></div>;
}
const title = (h: string, p: string) => <div style={{ marginBottom: 6 }}><h1 className="door-h">{h}</h1><p className="m">{p}</p></div>;

export function SignInForm({ paused }: { paused: string | null }) {
  const [s, act, busy] = useActionState(signIn, {});
  return (
    <form action={act} className="door-grid" noValidate>
      {title("Sign in", "Use the email your company invited.")}
      {paused && !s.error && <p className="note yellow" role="status">{paused} <Link href="/contact">Write to us</Link></p>}
      <Field label="Work email" name="email" type="email" autoComplete="username" placeholder="you@company.com" defaultValue={s.values?.email ?? ""} key={s.values?.email} />
      <Secret autoComplete="current-password" placeholder="Your password" />
      <div className="door-row"><label className="check"><input type="checkbox" name="keep" />Keep me signed in</label><Link href="/forgot">Forgot password</Link></div>
      <Wrong s={s} />
      <Go busy={busy}>Sign in</Go>
      <p className="m">New here? <Link href="/set-up">Set up your company</Link></p>
    </form>
  );
}
export function SetUpForm({ price }: { price: string }) {
  const [s, act, busy] = useActionState(setUp, {});
  const f = (label: string, name: string, placeholder: string, more = {}) => <Field label={label} name={name} placeholder={placeholder} defaultValue={s.values?.[name] ?? ""} {...more} />;
  return (
    <form action={act} className="door-grid" noValidate>
      {title("Set up your company", "You become its first super admin.")}
      {f("Company name", "company", "Marlin Ridge Energy", { autoComplete: "organization" })}
      <div className="grid2">{f("Field or asset", "field", "Okun field")}{f("First site", "site", "Okun Alpha")}</div>
      <div className="grid2">{f("Your name", "name", "Tari Briggs", { autoComplete: "name" })}{f("Work email", "email", "you@company.com", { type: "email", autoComplete: "username" })}</div>
      <Secret autoComplete="new-password" placeholder="At least 10 characters" />
      <div><b>Currencies you pay in</b><div style={{ display: "flex", gap: 22 }}><label className="check"><input type="checkbox" name="USD" defaultChecked />US dollar, $</label><label className="check"><input type="checkbox" name="NGN" defaultChecked />Naira, ₦</label></div></div>
      <Wrong s={s} />
      <Go busy={busy}>Create company</Go>
      <p className="m">{price}</p>
      <p className="m">Already set up? <Link href="/sign-in">Sign in</Link></p>
    </form>
  );
}
export function ForgotForm() {
  const [s, act, busy] = useActionState(forgot, {});
  return (
    <form action={act} className="door-grid" noValidate>
      {title("Choose a new password", "We send a link to your work email.")}
      {s.done ? <p className="note" role="status">{s.done}</p> : <>
        <Field label="Work email" name="email" type="email" autoComplete="username" placeholder="you@company.com" defaultValue={s.values?.email ?? ""} />
        <Wrong s={s} /><Go busy={busy}>Send the link</Go></>}
      <p className="m"><Link href="/sign-in">Back to sign in</Link></p>
    </form>
  );
}
export function PasswordForm({ kind, token, head, line, email }: { kind: "invite" | "reset"; token: string; head: string; line: string; email: string }) {
  const [s, act, busy] = useActionState(choosePassword.bind(null, kind, token), {});
  return (
    <form action={act} className="door-grid" noValidate>
      {title(head, line)}
      <Field label="Work email" value={email} readOnly autoComplete="username" style={{ background: "#f7fafc" }} />
      <Secret autoComplete="new-password" placeholder="At least 10 characters" autoFocus />
      <Wrong s={s} />
      <Go busy={busy}>{kind === "invite" ? "Join" : "Save and sign in"}</Go>
    </form>
  );
}
