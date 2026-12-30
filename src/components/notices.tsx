"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "./icons";
import { useRefs } from "./live";
import { daysBetween, dMonth } from "@/lib/dates";

type Notice = { id: number; text: string; tone: "blue" | "yellow" | "red" };
export const NoticeLine = ({ n, onClose }: { n: Notice; onClose?: () => void }) => (
  <div className={`notice ${n.tone}`} role={n.tone === "red" ? "alert" : "status"}><Icon name={n.tone === "blue" ? "horn" : "alert"} size={16} /><p>{n.text}</p>{onClose && <button aria-label="Hide this notice" onClick={onClose}><Icon name="close" size={14} /></button>}</div>
);
/** Lines from the people who run Loadline. Once hidden, one stays away on this device. */
export function Notices({ seen }: { seen: number[] }) {
  const { notices } = useRefs(), [gone, setGone] = useState(seen), list = notices.filter((n) => !gone.includes(n.id));
  const hide = (id: number) => { const next = [...gone, id].slice(-30); document.cookie = `notices=${next.join(".")}; path=/; max-age=31536000; samesite=lax`; setGone(next); };
  return list.length ? <div className="notices no-print">{list.map((n) => <NoticeLine key={n.id} n={n} onClose={() => hide(n.id)} />)}</div> : null;
}
/** Says when Loadline has to be paid. People who cannot pay only see it once it stops them. */
export function PayLine() {
  const { billing: { state, until, lockOn, renews }, can, today } = useRefs(), path = usePathname();
  if (!until || path === "/billing") return null;
  const left = daysBetween(today, until), days = left === 0 ? "today" : left === 1 ? "tomorrow" : `on ${dMonth(until)}`;
  const say = state === "locked" ? (can.pay ? "Loadline is read-only until it is paid. Nothing was deleted." : "Loadline is read-only until your company pays. Nothing was deleted. Ask a super admin or finance.")
    : !can.pay ? null : state === "due" ? `Loadline has to be paid. It becomes read-only on ${dMonth(lockOn!)}.` : left <= 3 && !renews ? `${state === "trial" ? "Your free days end" : "What you paid for ends"} ${days}.` : null;
  return say && <div className="notices no-print"><div className={`notice ${state === "locked" ? "red" : "yellow"}`} role="status"><Icon name="card" size={16} /><p>{say}{can.pay && <> <Link href="/billing">{state === "locked" || state === "due" ? "Pay now" : "Open billing"}</Link></>}</p></div></div>;
}
