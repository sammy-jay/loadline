"use client";
import { useActionState, useState, useTransition } from "react";
import { acceptInvite, answerLink, refuseLink, type LinkState } from "@/actions/links";
import { Field, Pick, Seg } from "@/components/ui";

const Wrong = ({ s }: { s: LinkState }) => (s.error ? <p className="error" role="alert">{s.error}</p> : null);
export function AnswerForm({ token, step }: { token: string; step: { id: number; text: string; note: string | null; who: string; company: string; from: string; name: string } }) {
  const [s, act, busy] = useActionState(answerLink.bind(null, token, step.id), {}), [say, setSay] = useState<"yes" | "date" | "no">("yes");
  if (s.done) return <p className="note green" role="status">{s.done}</p>;
  return (
    <form action={act} className="door-grid" noValidate>
      <div className="said"><b>{step.text}</b>{step.note && <p>{step.note}</p>}<span className="s">{step.who}, {step.company}</span></div>
      <div><Seg<"yes" | "date" | "no"> label="Your answer" value={say} onPick={setSay} items={[["yes", "Agree"], ["date", "Another date"], ["no", "Disagree"]]} /></div><input type="hidden" name="say" value={say} />
      {say === "date" && <Field label="The right date" name="from" defaultValue={s.values?.from || step.from} />}
      {say !== "yes" && <label className="field">{say === "no" ? "Why not" : "Why"}<textarea className="input" name="reason" style={{ height: 80 }} defaultValue={s.values?.reason} /></label>}
      <Field label="Your name" name="name" autoComplete="name" defaultValue={s.values?.name ?? step.name} />
      <Wrong s={s} /><button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : say === "yes" ? "I agree" : "Send answer"}</button>
      <p className="s">Your name, the time and your answer are kept with the record for both companies.</p>
    </form>
  );
}
export function ConnectForm({ token, from, me, parties }: { token: string; from: string; me: string; parties: [number, string][] }) {
  const [s, act, busy] = useActionState(acceptInvite.bind(null, token), {});
  return (
    <form action={act} className="door-grid join">
      <div><b>Connect {me} with {from}</b><p className="m">Hires and invoices you share with each other show up in both accounts. Nothing else is shared.</p></div>
      {parties.length > 0 && <Pick label={`Who is ${from} in your records?`} name="party" options={[[0, `Add ${from} as new`], ...parties]} />}
      <Wrong s={s} /><button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : "Connect"}</button>
    </form>
  );
}
export function DeclineForm({ token, from }: { token: string; from: string }) {
  const [asked, ask] = useState(false), [s, set] = useState<LinkState>({}), [busy, go] = useTransition();
  if (s.done) return <p className="note" role="status">{s.done} They cannot share hires with you any more.</p>;
  return <div><p className="s">{asked ? <>This tells {from} that you do not want to work this way. <button type="button" className="link" disabled={busy} onClick={() => go(async () => set(await refuseLink(token)))}>Yes, tell them</button> or <button type="button" className="link" onClick={() => ask(false)}>keep it</button>.</> : <button type="button" className="link" onClick={() => ask(true)}>No thanks, stop sharing with me</button>}</p><Wrong s={s} /></div>;
}
