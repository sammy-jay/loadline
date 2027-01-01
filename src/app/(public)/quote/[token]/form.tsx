"use client";
import { useActionState, useState } from "react";
import { decideQuote } from "@/actions/links";
import { Field, Seg } from "@/components/ui";

export function QuoteForm({ token, from }: { token: string; from: string }) {
  const [s, act, busy] = useActionState(decideQuote.bind(null, token), {}), [say, setSay] = useState<"yes" | "no">("yes");
  if (s.done) return <p className="note green" role="status">{s.done}</p>;
  return (
    <form action={act} className="door-grid" noValidate>
      <div><Seg<"yes" | "no"> label="Your answer" value={say} onPick={setSay} items={[["yes", "Accept"], ["no", "Decline"]]} /></div><input type="hidden" name="say" value={say} />
      <Field label="Your name" name="name" autoComplete="name" defaultValue={s.values?.name} />
      <label className="field">{say === "yes" ? "Message" : "Why not"}<textarea className="input" name="reason" style={{ height: 80 }} defaultValue={s.values?.reason} placeholder="Optional" /></label>
      {s.error && <p className="error" role="alert">{s.error}</p>}
      <button className="btn primary door-go" disabled={busy}>{busy ? "One moment" : say === "yes" ? "Accept the quote" : "Decline the quote"}</button>
      <p className="s">{from} sees your name and answer right away.</p>
    </form>
  );
}
