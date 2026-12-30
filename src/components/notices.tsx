"use client";
import { useState } from "react";
import { Icon } from "./icons";
import { useRefs } from "./live";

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
