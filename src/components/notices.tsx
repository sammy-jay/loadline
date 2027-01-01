"use client";
import { APP_NAME } from "@/lib/app";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
import { useLive, useRefs } from "./live";
import { daysBetween, dMonth } from "@/lib/dates";

type Notice = { id: number; text: string; tone: "blue" | "yellow" | "red" };
export const NoticeLine = ({ n, onClose }: { n: Notice; onClose?: () => void }) => (
  <div className={`notice ${n.tone}`} role={n.tone === "red" ? "alert" : "status"}><Icon name={n.tone === "blue" ? "horn" : "alert"} size={16} /><p>{n.text}</p>{onClose && <button aria-label="Hide this notice" onClick={onClose}><Icon name="close" size={14} /></button>}</div>
);
/** Lines from the people who run the app. Once hidden, one stays away on this device. */
export function Notices({ seen }: { seen: number[] }) {
  const { notices } = useRefs(), [gone, setGone] = useState(seen), list = notices.filter((n) => !gone.includes(n.id));
  const hide = (id: number) => { const next = [...gone, id].slice(-30); document.cookie = `notices=${next.join(".")}; path=/; max-age=31536000; samesite=lax`; setGone(next); };
  return list.length ? <div className="notices no-print">{list.map((n) => <NoticeLine key={n.id} n={n} onClose={() => hide(n.id)} />)}</div> : null;
}
/** Says when the app has to be paid. People who cannot pay only see it once it stops them. */
export function PayLine() {
  const { billing: { state, until, lockOn, renews }, can, today } = useRefs(), path = usePathname();
  if (!until || path === "/billing") return null;
  const left = daysBetween(today, until), days = left === 0 ? "today" : left === 1 ? "tomorrow" : `on ${dMonth(until)}`;
  const say = state === "locked" ? (can.pay ? `${APP_NAME} is read-only until it is paid. Nothing was deleted.` : `${APP_NAME} is read-only until your company pays. Nothing was deleted. Ask a super admin or finance.`)
    : !can.pay ? null : state === "due" ? `${APP_NAME} has to be paid. It becomes read-only on ${dMonth(lockOn!)}.` : left <= 3 && !renews ? `${state === "trial" ? "Your free days end" : "What you paid for ends"} ${days}.` : null;
  return say && <div className="notices no-print"><div className={`notice ${state === "locked" ? "red" : "yellow"}`} role="status"><Icon name="card" size={16} /><p>{say}{can.pay && <> <Link href="/billing">{state === "locked" || state === "due" ? "Pay now" : "Open billing"}</Link></>}</p></div></div>;
}
/** An address nobody confirmed yet, and the sample records, each with what to do about it. */
export function Hints() {
  const { refs: { unconfirmed, sample, can }, act } = useLive(), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const go = async (action: string, done: string) => { setBusy(true); const r = await act(action, {}, { done }); setBusy(false); if (!r.ok) return; if (action === "email.confirm") setSent(true); };
  if (!unconfirmed && !sample) return null;
  return <div className="notices no-print">
    {unconfirmed && <div className="notice yellow" role="status"><Icon name="mail" size={16} /><p>{sent ? "Sent. Look in your inbox, and in the spam folder too." : "Confirm your email address, so you can invite people and share hires. The link is in your inbox."}</p>{!sent && <button className="hint-btn" disabled={busy} onClick={() => void go("email.confirm", "Link sent")}>Send it again</button>}</div>}
    {sample && <div className="notice" role="status"><Icon name="box" size={16} /><p>You are looking at sample records, marked &quot;sample&quot;. Nothing in them is real.</p>{can.people && <button className="hint-btn" disabled={busy} onClick={() => void go("sample.remove", "Sample records removed")}>Remove them</button>}</div>}
  </div>;
}
