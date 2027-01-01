"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { doingNow, useLive } from "./live";
import { roleName } from "@/lib/sides";
import { firstWord, initials, plural } from "@/lib/format";

const TINTS = ["#d8ebf7", "#e3f1ee", "#fdf0d2", "#efe6fa", "#fde4e0", "#e6efd8"], INKS = ["#02567f", "#0f5e54", "#6d4700", "#5a2f91", "#9c2b1f", "#3f5c12"];
/** The same person has the same colour on every screen. */
export const tint = (user: number) => ({ background: TINTS[user % TINTS.length], color: INKS[user % INKS.length] });

/** Colleagues who have the app open, in soft colours with a green dot. You are never among them, see `Me`. Nothing shows while you are the only one. */
export function Here() {
  const { others, refs } = useLive(), path = usePathname();
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  // Someone can have several tabs open. The one on this page counts first, then one where they are filling something in.
  const people = [...new Map([...others].sort((a, b) => Number(a.path === path) - Number(b.path === path) || Number(!!a.pop) - Number(!!b.pop)).map((x) => [x.user, x])).values()].sort((a, b) => Number(b.path === path) - Number(a.path === path) || a.name.localeCompare(b.name));
  if (!people.length) return null;
  const say = people.length === 1 ? `${people[0].name} is online too` : `${plural(people.length, "other person", "other people")} online`;
  return (
    <div className="here" ref={box}>
      <button aria-expanded={open} aria-label={say} title={say} onClick={() => setOpen(!open)}>
        {people.slice(0, 3).map((x) => <span key={x.user} className="avatar live" style={tint(x.user)}>{initials(x.name)}</span>)}
        <span className="say" aria-hidden="true">{people.length === 1 ? `${firstWord(people[0].name)} is online` : `${people.length} others online`}</span>
        {people.length > 1 && <span className="sum" aria-hidden="true">+{people.length - 1}</span>}
      </button>
      {open && <div className="here-list" role="dialog" aria-label="Online now">
        <div className="here-head"><b>Online now</b><span className="s">{plural(people.length + 1, "person", "people")}</span></div>
        <ul><li><span className="avatar you">{initials(refs.user.name)}</span><span className="grow min0"><b>You</b><span className="s">{refs.user.name}, {roleName(refs.user.role, refs.side)}</span></span></li>
          {people.map((x) => { const p = refs.people.find((y) => y.id === x.user); return (
          <li key={x.user}><span className="avatar live" style={tint(x.user)}>{initials(x.name)}</span><span className="grow min0"><b>{x.name}</b><span className="s">{doingNow(x)}{p ? `, ${roleName(p.role, refs.side)}` : ""}</span></span>
            {x.path === path ? <span className="s green">On this page</span> : <Link href={x.path || "/overview"} onClick={() => setOpen(false)} aria-label={`Go to where ${firstWord(x.name)} is`}>Go there</Link>}</li>); })}</ul>
        <p className="s">You can all work at the same time. Changes show on every screen as they are made.</p>
      </div>}
    </div>
  );
}
