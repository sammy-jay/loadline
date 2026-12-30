"use client";
import { useActionState } from "react";
import { sendContact } from "@/actions/contact";
import { Icon } from "@/components/icons";

export function ContactForm() {
  const [s, act, busy] = useActionState(sendContact, {});
  if (s.done) return <div className="sent-note" role="status"><span className="empty-mark"><Icon name="check" size={22} /></span><h2>Your message is with us</h2><p>We reply to {s.done}.</p></div>;
  const v = s.values ?? {};
  return (
    <form action={act} className="contact-form" noValidate>
      <div className="grid2"><label>Your name<input name="name" autoComplete="name" defaultValue={v.name} maxLength={80} /></label><label>Work email<input name="email" type="email" autoComplete="email" defaultValue={v.email} maxLength={200} /></label></div>
      <label><span>Company <small>Optional</small></span><input name="company" autoComplete="organization" defaultValue={v.company} maxLength={80} /></label>
      <label>What would you like to know?<textarea name="message" rows={7} defaultValue={v.message} maxLength={4000} /></label>
      {/* People never see this box. Programs that fill in every box do. */}
      <label className="trap" aria-hidden="true">Leave this empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
      {s.error && <p className="error" role="alert">{s.error}</p>}
      <button className="cta solid" disabled={busy}>{busy ? "Sending" : "Send message"}</button>
      <p className="fine">We use these details only to reply to you.</p>
    </form>
  );
}
