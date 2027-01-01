"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, Mark, type IconName } from "@/components/icons";
import { useTight } from "@/components/nav";
import { initials } from "@/lib/format";
import { ownerSignOut } from "../doors";
import { useOwner } from "./live";

type Item = [href: string, label: string, icon: IconName, count?: number];
function useAway(open: boolean, shut: () => void) {
  const box = useRef<HTMLDivElement>(null), to = useRef(shut);
  useEffect(() => { to.current = shut; });
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) to.current(); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") to.current(); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  return box;
}

export function OwnerNav() {
  const { shell } = useOwner(), path = usePathname(), small = useTight();
  const [open, setOpen] = useState(false), box = useAway(open, () => setOpen(false));
  const groups: [string, Item[]][] = [
    ["", [["/owner", "Overview", "overview"]]],
    ["Clients", [["/owner/companies", "Companies", "building", shell.companies.length || undefined], ["/owner/people", "People", "team"], ["/owner/billing", "Billing", "card"]]],
    ["Contact", [["/owner/messages", "Messages", "message", shell.letters || undefined], ["/owner/notices", "Notices", "horn"], ["/owner/emails", "Emails", "mail"]]],
    [APP_NAME, [["/owner/log", "Owner log", "history"], ["/owner/settings", "Settings", "settings"]]],
  ];
  const here = (href: string) => (href === "/owner" ? path === href : path === href || path.startsWith(href + "/"));
  const quick: Item[] = [["/owner", "Overview", "overview"], ["/owner/companies", "Companies", "building"], ["/owner/people", "People", "team"], ["/owner/messages", "Messages", "message", shell.letters || undefined]];
  return <>
    <nav className="tab-bar" aria-label="Main pages">
      {quick.map(([href, label, icon, n]) => <Link key={href} href={href} aria-current={here(href) ? "page" : undefined}><Icon name={icon} size={21} />{label}{n && <i />}</Link>)}
      <button aria-expanded={open} className={quick.some(([href]) => here(href)) ? undefined : "on"} onClick={() => setOpen(true)}><Icon name="menu" size={21} />Menu</button>
    </nav>
    {open && <div className="side-veil" />}
    <div ref={box} className={`side${small ? " small" : ""}${open ? " open" : ""}`} onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
      <div className="brand">
        <span className="logo"><Mark /></span><span className="grow min0"><b>{APP_NAME}</b><span className="s">Owner</span></span>
        <button className="side-close" aria-label="Close menu" onClick={() => setOpen(false)}><Icon name="close" size={18} /></button>
      </div>
      <nav aria-label="Main">{groups.map(([group, items]) => (
        <div key={group} className="set-of">
          {group && <><div className="group">{group}</div><div className="rule" /></>}
          {items.map(([href, label, icon, n]) => <Link key={href} href={href} className="item" aria-current={here(href) ? "page" : undefined} aria-label={n ? `${label}, ${n}` : label}><Icon name={icon} /><span className="label">{label}</span>{n !== undefined && <span className="n">{n}</span>}<span className="tip" aria-hidden="true">{label}</span></Link>)}
        </div>))}</nav>
      <div className="rest" />
      <Link href="/owner/people?tab=online" className="state"><i className={shell.online ? "lamp" : "lamp off"} /><span className="label">{shell.online ? `${shell.online} online now` : "Nobody online"}</span></Link>
    </div>
  </>;
}

export function OwnerTop({ title, sub, crumb, children }: { title: string; sub?: ReactNode; crumb?: [string, string]; children?: ReactNode }) {
  const { shell: { me } } = useOwner(), [open, setOpen] = useState(false), box = useAway(open, () => setOpen(false)), mark = <span className="avatar you">{initials(me.name)}</span>;
  return (
    <header className="top">
      <div className="top-row">
        {crumb && <><Link href={crumb[1]} className="back ph" aria-label={`Back to ${crumb[0].toLowerCase()}`}><Icon name="left" size={20} /></Link><Link href={crumb[1]} className="crumb wide-only">{crumb[0]}</Link><span className="crumb-line wide-only" aria-hidden="true">/</span></>}
        <div className="titles"><h1>{title}</h1>{sub && <span className="sub">{sub}</span>}</div><span className="grow" />
        <div className="top-who"><div className="mine" ref={box}>
          <button className="mine-btn" aria-expanded={open} aria-label={`Your account, ${me.name}`} title={`You, ${me.name}`} onClick={() => setOpen(!open)}>{mark}</button>
          {open && <div className="mine-menu">
            <div className="mine-head">{mark}<span className="min0"><b className="clip">{me.name}</b><span className="s">You, owner of {APP_NAME}</span><span className="s clip">{me.email}</span></span></div>
            <Link href="/owner/settings" onClick={() => setOpen(false)}><Icon name="settings" size={15} />Settings</Link>
            <form action={ownerSignOut}><button><Icon name="signOut" size={15} />Sign out</button></form>
          </div>}
        </div></div>
      </div>
      <div className="top-acts-row">{children}</div>
    </header>
  );
}
