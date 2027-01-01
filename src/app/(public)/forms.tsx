"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { choosePassword, confirmEmail, forgot, setUp, signIn, signInCode, type FormState } from "@/actions/auth";
import type { CompanyKind } from "@/db/schema";
import { Field } from "@/components/ui";
import { KINDS, QUESTIONS, sidesOf } from "@/lib/sides";

const Go = ({ busy, children }: { busy: boolean; children: string }) => <button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : children}</button>;
const Wrong = ({ s }: { s: FormState }) => (s.error ? <p className="error" role="alert">{s.error}</p> : null);
/** A password box people can look into, so a typing mistake is easy to find. */
function Secret({ label = "Password", ...rest }: { label?: string; autoComplete: string; placeholder: string; autoFocus?: boolean }) {
  const [seen, see] = useState(false);
  return <div className="field"><label htmlFor="password">{label}</label><span className="secret"><input id="password" name="password" type={seen ? "text" : "password"} className="input" {...rest} /><button type="button" aria-pressed={seen} aria-label={seen ? "Hide the password" : "Show the password"} onClick={() => see(!seen)}>{seen ? "Hide" : "Show"}</button></span></div>;
}
const title = (h: string, p: string) => <div style={{ marginBottom: 6 }}><h1 className="door-h">{h}</h1><p className="m">{p}</p></div>;

export function SignInForm({ paused, next }: { paused: string | null; next?: string }) {
  const [s, act, busy] = useActionState(signIn, {}), [keep, setKeep] = useState(false);
  if (s.ticket) return <CodeForm key={s.ticket} ticket={s.ticket} keep={keep} next={next} />;
  return (
    <form action={act} className="door-grid" noValidate>
      {title("Sign in", "Use the email your company invited.")}
      {paused && !s.error && <p className="note yellow" role="status">{paused} <Link href="/contact">Write to us</Link></p>}
      {next && <input type="hidden" name="next" value={next} />}
      <Field label="Work email" name="email" type="email" autoComplete="username" placeholder="you@company.com" defaultValue={s.values?.email ?? ""} key={s.values?.email} />
      <Secret autoComplete="current-password" placeholder="Your password" />
      <div className="door-row"><label className="check"><input type="checkbox" name="keep" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Keep me signed in</label><Link href="/forgot">Forgot password</Link></div>
      <Wrong s={s} />
      <Go busy={busy}>Sign in</Go>
      <p className="m">New here? <Link href="/set-up">Set up your company</Link></p>
    </form>
  );
}
function CodeForm({ ticket, keep, next }: { ticket: string; keep: boolean; next?: string }) {
  const [s, act, busy] = useActionState(signInCode.bind(null, ticket), {} as FormState);
  return (
    <form action={act} className="door-grid" noValidate>
      {title("One more step", "Open the app with your codes, and type the six digits for this account.")}
      {keep && <input type="hidden" name="keep" value="on" />}{next && <input type="hidden" name="next" value={next} />}
      <Field label="Code" name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123 456" autoFocus />
      <Wrong s={s} />
      <Go busy={busy}>Sign in</Go>
      <p className="m">No phone at hand? Type one of your spare codes. Each one works once.</p>
      <p className="m"><a href="/sign-in">Start again</a></p>
    </form>
  );
}
const COUNTRIES = ["Nigeria", "Ghana", "Angola", "Cameroon", "Equatorial Guinea", "Gabon", "Senegal", "Côte d'Ivoire", "Mozambique", "Namibia", "South Africa", "Kenya", "Uganda", "United Arab Emirates", "United Kingdom", "Norway", "United States"];
type From = { token: string; kind: CompanyKind; company: string; email: string; who: string; by: string };
/** Three short steps. All of them stay on the page, so going back loses nothing. */
export function SetUpForm({ price, from }: { price: string; from: From | null }) {
  const [s, act, busy] = useActionState(setUp, {}), [step, setStep] = useState(0), [kind, setKind] = useState<CompanyKind | "">(from?.kind ?? ""), [bad, setBad] = useState(""), [seen, setSeen] = useState(s);
  if (seen !== s) { setSeen(s); setBad(""); }
  const start: Record<string, string> = { company: from?.company ?? "", email: from?.email ?? "", name: from?.who ?? "", country: "Nigeria" };
  const f = (label: string, name: string, placeholder: string, more = {}) => <Field label={label} name={name} placeholder={placeholder} defaultValue={s.values?.[name] ?? start[name] ?? ""} {...more} />;
  const on = (e: { currentTarget: HTMLButtonElement }) => {
    const d = new FormData(e.currentTarget.form!), need = step === 0 ? [] : [["company", "the company name"], ...(kind === "service" ? [["site", "your base"]] : [["field", "the field or asset"], ["site", "the first site"]])], miss = need.find(([k]) => !String(d.get(k) ?? "").trim());
    if (!kind) return setBad("Pick what your company does");
    if (miss) return setBad(`Fill in ${miss[1]}`);
    setBad(""); setStep(step + 1);
  };
  const back = <button type="button" className="btn door-go" onClick={() => { setBad(""); setStep(step - 1); }}>Back</button>, going = <button type="button" className="btn primary door-go grow" onClick={on}>Carry on</button>;
  return (
    <form action={act} className="door-grid" noValidate onKeyDown={(e) => { if (e.key === "Enter" && step < 2 && (e.target as HTMLElement).tagName === "INPUT") { e.preventDefault(); (e.currentTarget.querySelector(".grow.door-go") as HTMLElement | null)?.click(); } }}>
      <p className="s" aria-live="polite">Step {step + 1} of 3</p>
      {from && <input type="hidden" name="from" value={from.token} />}
      <div className="door-grid" hidden={step !== 0}>
        {title("What does your company do?", from ? `${from.by} shared a hire with you. This is the side you need for it.` : "It decides which pages you start with. You can change it later.")}
        <div className="job-pick" role="radiogroup" aria-label="What your company does">{(Object.keys(KINDS) as CompanyKind[]).map((k) => <label key={k} className={kind === k ? "on" : undefined}><input type="radio" name="kind" value={k} checked={kind === k} onChange={() => { setKind(k); setBad(""); }} /><span><b>{KINDS[k].title}</b><span className="m">{KINDS[k].say}</span></span></label>)}</div>
      </div>
      <div className="door-grid" hidden={step !== 1}>
        {title("About your company", "Short answers, so the right things are there on the first day.")}
        {f("Company name", "company", "Marlin Ridge Energy", { autoComplete: "organization" })}
        {kind === "service" ? <div className="grid2">{f("Your base", "site", "Onne yard")}<Country value={s.values?.country ?? "Nigeria"} /></div> : <><div className="grid2">{f("Field or asset", "field", "Okun field")}{f("First site", "site", "Okun Alpha")}</div><Country value={s.values?.country ?? "Nigeria"} /></>}
        {kind && sidesOf(kind).flatMap((x) => QUESTIONS[x]).map((x) => x.many ? <fieldset key={x.key} className="ticks"><legend>{x.ask}</legend><div className="tick-row">{x.options!.map((o) => <label key={o} className="check"><input type="checkbox" name={x.key} value={o} />{o}</label>)}</div></fieldset>
          : x.options ? <label key={x.key} className="field">{x.ask}<select className="input" name={x.key} defaultValue=""><option value="">Choose</option>{x.options.map((o) => <option key={o}>{o}</option>)}</select></label> : <Field key={x.key} label={x.ask} name={x.key} placeholder={x.hold} />)}
      </div>
      <div className="door-grid" hidden={step !== 2}>
        {title("And you", "You become its first super admin.")}
        <div className="grid2">{f("Your name", "name", "Tari Briggs", { autoComplete: "name" })}{f("Work email", "email", "you@company.com", { type: "email", autoComplete: "username" })}</div>
        <Secret autoComplete="new-password" placeholder="At least 10 characters" />
        <div><b>Currencies you {kind === "service" ? "bill" : "pay"} in</b><div style={{ display: "flex", gap: 22 }}><label className="check"><input type="checkbox" name="USD" defaultChecked />US dollar, $</label><label className="check"><input type="checkbox" name="NGN" defaultChecked />Naira, ₦</label></div></div>
      </div>
      {bad ? <p className="error" role="alert">{bad}</p> : step === 2 && <Wrong s={s} />}
      <div className="door-steps">{step > 0 && back}{step < 2 ? going : <button className="btn primary door-go grow" disabled={busy}>{busy ? "One moment" : "Create company"}</button>}</div>
      <p className="m">{price}</p>
      <p className="m">Already set up? <Link href={from ? `/sign-in?next=/hire/${from.token}` : "/sign-in"}>Sign in</Link></p>
    </form>
  );
}
const Country = ({ value }: { value: string }) => <label className="field">Country<input className="input" name="country" list="countries" defaultValue={value} autoComplete="country-name" /><datalist id="countries">{COUNTRIES.map((c) => <option key={c} value={c} />)}</datalist></label>;
export function ConfirmForm({ token }: { token: string }) {
  const [s, act, busy] = useActionState(async () => confirmEmail(token), {} as FormState);
  return s.done ? <div className="door-grid">{title("Confirmed", `${s.done} is yours. You can invite people now.`)}<Link href="/overview" className="btn primary door-go">Open the app</Link></div>
    : <form action={act} className="door-grid">{title("Confirm your email", "Press the button to show that this address is yours.")}<Wrong s={s} /><Go busy={busy}>Confirm</Go></form>;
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
