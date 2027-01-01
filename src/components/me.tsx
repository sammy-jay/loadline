"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { useLive } from "./live";
import { forget } from "@/lib/offline";
import { initials } from "@/lib/format";
import { roleName } from "@/lib/sides";
import { signOut } from "@/actions/auth";

/** Signs out, after a warning when something has not been sent yet. */
export function SignOut() {
  const { refs, online, waiting, toast } = useLive(), one = waiting.length === 1;
  return (
    <form action={signOut} onSubmit={(e) => {
      if (!online) { e.preventDefault(); toast("Signing out needs a connection", "bad"); }
      else if (waiting.length && !confirm(`${one ? "1 change has" : `${waiting.length} changes have`} not been sent. Sign out and lose ${one ? "it" : "them"}?`)) e.preventDefault();
      else void forget(refs.user.id).catch(() => {});
    }}><button><Icon name="signOut" size={15} />Sign out</button></form>
  );
}

/** Your own mark: solid blue and always last, so it is never mistaken for a colleague. */
export function Me() {
  const { refs: { user, company, side } } = useLive();
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <div className="mine" ref={box}>
      <button className="mine-btn" aria-expanded={open} aria-label={`Your account, ${user.name}`} title={`You, ${user.name}`} onClick={() => setOpen(!open)}><span className="avatar you">{initials(user.name)}</span></button>
      {open && <div className="mine-menu">
        <div className="mine-head"><span className="avatar you">{initials(user.name)}</span><span className="min0"><b className="clip">{user.name}</b><span className="s">You, {roleName(user.role, side)}</span><span className="s clip">{company.name}</span></span></div>
        <Link href="/settings" onClick={() => setOpen(false)}><Icon name="settings" size={15} />Settings</Link>
        <Link href="/sync" onClick={() => setOpen(false)}><Icon name="offline" size={15} />Offline copy</Link>
        <SignOut />
      </div>}
    </div>
  );
}
