"use client";
import { useState } from "react";
import type { ViewData } from "@/data/views";
import { useDraft } from "@/components/draft";
import { useLive } from "@/components/live";
import { Pick, Pill } from "@/components/ui";
import { ALERT_KINDS, ALERTS, mayGet, type AlertKind } from "@/lib/alert-kinds";
import { when } from "@/lib/dates";
import { plural } from "@/lib/format";

type Data = ViewData<"settings">;
const STATUS: Record<string, [string, "green" | "yellow" | "red" | "grey"]> = { sent: ["Sent", "green"], waiting: ["Waiting", "yellow"], sending: ["Sending", "yellow"], failed: ["Not sent", "red"], kept: ["Only kept", "grey"] };

/** What this person gets by email. Each choice is saved as it is made. */
export function EmailChoices({ emails, connected }: { emails: Data["emails"]; connected: boolean }) {
  const { refs: { user, company }, act, toast } = useLive();
  const { f, set, drop } = useDraft(emails);
  const change = async (to: Partial<typeof emails>) => {
    set(to);
    const next = { ...f, ...to }, out = await act("emails.save", next, { quiet: true });
    if (!out.ok) { toast(out.error, "bad"); return drop(next); }
    await out.fresh; drop(next);
  };
  const kinds = ALERT_KINDS.filter((k) => mayGet(user.role, k)), flip = (k: AlertKind, on: boolean) => void change({ on: on ? [...f.on, k] : f.on.filter((x) => x !== k) });
  return <>
    {!connected && <p className="note yellow" style={{ marginBottom: 16 }}>No mailbox is connected yet, so nothing goes out for now. Your choices are kept and start working once it is.</p>}
    <fieldset className="ticks"><legend>Email me when</legend>{kinds.map((k) => <label key={k} className="check"><input type="checkbox" checked={f.on.includes(k)} onChange={(e) => flip(k, e.target.checked)} />{ALERTS[k].label}</label>)}</fieldset>
    <p className="s" style={{ margin: "8px 0 18px" }}>You hear about each thing once, and several at the same time come in one email.</p>
    <div className="grid2">
      <Pick label="Morning summary" value={f.summary} onChange={(e) => void change({ summary: e.target.value as typeof f.summary })} options={[["day", "Every day"], ["week", "Monday to Friday"], ["off", "Do not send it"]]} />
      {f.summary !== "off" && <Pick label="Sent at" value={f.at} onChange={(e) => void change({ at: e.target.value })} options={["05:00", "06:00", "07:00", "08:00", "09:00", "12:00", "18:00"].concat(f.at).filter((x, n, all) => all.indexOf(x) === n).sort()} />}
    </div>
    {f.summary !== "off" && <p className="s" style={{ marginTop: 8 }}>What needs you at {company.name}, what comes up this week, and yesterday in figures. It goes to {user.email}.</p>}
  </>;
}

/** The mailbox everything goes out from, for the people who look after it. */
export function Mailbox({ post }: { post: NonNullable<Data["post"]> }) {
  const { refs: { today, user } } = useLive();
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const failed = post.recent.filter((m) => m.status === "failed").length;
  const test = async () => {
    setBusy(true); setSaid(null);
    try {
      const r = await fetch("/api/mail/test", { method: "POST" }), body = await r.json();
      setSaid(r.ok ? { ok: true, text: `Sent to ${body.to}. Look in the spam folder too if it does not show up.` } : { ok: false, text: body.error });
    } catch { setSaid({ ok: false, text: "This needs a connection. Try again when you are back online." }); }
    setBusy(false);
  };
  return <>
    {post.from ? <>
      <div className="between" style={{ gap: 16 }}><div className="min0"><b className="b wrap">{post.from}</b><div className="s">Through {post.host}</div></div><button type="button" className="btn" disabled={busy} onClick={test}>{busy ? "Sending" : "Send me a test"}</button></div>
      {said && <p className={`note ${said.ok ? "green" : "red"}`} role="status" style={{ marginTop: 12 }}>{said.text}</p>}
    </> : <div className="note"><b className="b">Not connected yet</b><p style={{ marginTop: 4 }}>Add SMTP_USER, SMTP_PASS and MAIL_FROM to the server&apos;s .env file and start it again. For a Hostinger mailbox the server is smtp.hostinger.com, port 465. Then come back here and send a test to {user.email}.</p></div>}
    {post.recent.length > 0 && <div style={{ marginTop: 20 }}>
      <div className="between"><b className="b">Last {plural(post.recent.length, "email")}</b>{failed > 0 && <span className="s red">{failed} not sent</span>}</div>
      <div className="scroll"><table className="tbl end fits rows flush" style={{ "--h": "48px" } as never}>
        <thead><tr><th style={{ width: "46%" }}>Email</th><th style={{ width: "32%" }}>When</th><th className="r" style={{ width: "22%" }}>Status</th></tr></thead>
        <tbody>{post.recent.map((m) => { const [label, tone] = STATUS[m.status]; return <tr key={m.id}><th className="t"><div className="b5 clip" title={m.subject}>{m.subject}</div><div className="s clip" title={m.to}>{m.to}</div><span className="ph">{when(m.at, today)}</span></th><td>{when(m.at, today)}</td><td className="r v1"><Pill tone={tone}>{label}</Pill>{m.error && m.status !== "sent" && <div className="s wrap">{m.error}</div>}</td></tr>; })}</tbody>
      </table></div></div>}
  </>;
}
