"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon, Mark, type IconName } from "./icons";
import { useLive } from "./live";
import { SignOut } from "./me";
import { initials } from "@/lib/format";
import { can } from "@/lib/roles";

/** A tablet held upright has no room for the wide menu, so it shows icons there. */
const TIGHT = "(min-width: 701px) and (max-width: 1000px)";
const onTight = (told: () => void) => { const m = matchMedia(TIGHT); m.addEventListener("change", told); return () => m.removeEventListener("change", told); };

type Item = [href: string, label: string, icon: IconName, count?: number];

export const useTight = () => useSyncExternalStore(onTight, () => matchMedia(TIGHT).matches, () => false);

export function Nav({ small: startSmall }: { small: boolean }) {
  const { refs, online, waiting } = useLive();
  const path = usePathname();
  const [picked, setSmall] = useState(startSmall), tight = useTight(), small = picked || tight;
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { counts, user, company } = refs;
  const see = (x: Parameters<typeof can>[1]) => can(user.role, x, "View");

  useEffect(() => {
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setMine(false); setOpen(false); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMine(false); setOpen(false); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, []);
  const toggle = () => { document.cookie = `menu=${small ? "" : "small"}; path=/; max-age=31536000; samesite=lax`; setSmall(!small); };

  const groups: [string, Item[]][] = [
    ["", [["/overview", "Overview", "overview"], ["/calendar", "Calendar", "calendar"]]],
    ["Field", [...(see("Rentals") ? [["/rentals", "Rentals", "timer", counts.rentals || undefined] as Item] : []), ...(see("Inventory") ? [["/inventory", "Inventory", "box", counts.inventory || undefined] as Item] : []), ...(see("AGO tracker") ? [["/ago", "AGO tracker", "fuel"] as Item] : []), ...(see("Backload") ? [["/backload", "Backload", "ship", counts.backload || undefined] as Item] : [])]],
    ["Money", [...(see("Service charges") ? [["/service-charges", "Service charges", "receipt", counts.late || undefined] as Item] : []), ["/contractors", "Contractors", "building"]]],
    ["Records", [["/files", "Files", "folder"], ["/reports", "Reports", "chart"], ["/activity", "Activity log", "history"]]],
    ["Company", [["/team", "Team", "team"], ...(see("Loadline billing") ? [["/billing", "Billing", "card"] as Item] : []), ["/settings", "Settings", "settings"]]],
  ];
  const here = (href: string) => path === href || path.startsWith(href + "/") || (href === "/inventory" && path.startsWith("/import"));
  const stuck = waiting.filter((w) => w.state === "conflict").length;
  const saved = online && !waiting.length ? "All changes saved" : online ? (stuck ? `${stuck} to decide` : `${waiting.length} to send`) : `Offline, ${waiting.length} to send`;

  // On a phone the four pages people open most sit at the bottom, with everything else under Menu.
  const quick = ([["/overview", "Overview", "overview"], ["/rentals", "Rentals", "timer", see("Rentals")], ["/inventory", "Inventory", "box", see("Inventory")], ["/ago", "AGO", "fuel", see("AGO tracker")], ["/backload", "Backload", "ship", see("Backload")], ["/service-charges", "Charges", "receipt", see("Service charges")], ["/contractors", "Contractors", "building"], ["/files", "Files", "folder"]] as [string, string, IconName, boolean?][]).filter((x) => x[3] !== false).slice(0, 4);

  return <>
    <nav className="tab-bar" aria-label="Main pages">
      {quick.map(([href, label, icon]) => <Link key={href} href={href} aria-current={here(href) ? "page" : undefined}><Icon name={icon} size={21} />{label}</Link>)}
      <button aria-expanded={open} className={quick.some(([href]) => here(href)) ? undefined : "on"} onClick={() => setOpen(true)}><Icon name="menu" size={21} />Menu{(!online || waiting.length > 0) && <i />}</button>
    </nav>
    {open && <div className="side-veil" />}
    <div ref={box} className={`side${small ? " small" : ""}${open ? " open" : ""}`} onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
      <div className="brand">
        <span className="logo"><Mark /></span>
        <span className="grow min0"><b>{company.name}</b><span className="s">{company.field}</span></span>
        <button className="toggle" aria-label={small ? "Open menu" : "Shrink menu to icons"} onClick={toggle}><Icon name={small ? "widen" : "shrink"} /></button>
        <button className="side-close" aria-label="Close menu" onClick={() => setOpen(false)}><Icon name="close" size={18} /></button>
      </div>
      <nav aria-label="Main">
        {groups.map(([group, items]) => (
          <div key={group} className="set-of">
            {group && <><div className="group">{group}</div><div className="rule" /></>}
            {items.map(([href, label, icon, n]) => (
              <Link key={href} href={href} className="item" aria-current={here(href) ? "page" : undefined} aria-label={n ? `${label}, ${n}` : label}>
                <Icon name={icon} /><span className="label">{label}</span>{n !== undefined && <span className="n">{n}</span>}<span className="tip" aria-hidden="true">{label}</span>
              </Link>
            ))}
          </div>
        ))}
      </nav>
      <div className="rest" />
      <Link href="/sync" className={`state${online && !waiting.length ? "" : " off"}`} aria-label={online || waiting.length !== 1 ? saved : "Offline, 1 change to send"}>
        <Icon name={online && !waiting.length ? "check" : "offline"} size={14} /><span className="label">{saved}</span>
      </Link>
      {mine && (
        <div className="account">
          <Link href="/sync" onClick={() => setMine(false)}><Icon name="offline" size={14} />Offline copy</Link>
          <SignOut />
        </div>
      )}
      <button className="me-row" aria-expanded={mine} aria-label={`${user.name}, ${user.role}. Account menu`} onClick={() => setMine(!mine)}>
        <span className="avatar you">{initials(user.name)}</span><span className="min0"><b>{user.name}</b><span className="s">{user.role}</span></span>
      </button>
    </div>
  </>;
}
