"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, Mark, type IconName } from "./icons";
import { useLive } from "./live";
import { forget } from "@/lib/offline";
import { initials } from "@/lib/format";
import { can } from "@/lib/roles";
import { signOut } from "@/actions/auth";

type Item = [href: string, label: string, icon: IconName, count?: number];

export function Nav({ small: startSmall }: { small: boolean }) {
  const { refs, online, waiting, toast } = useLive();
  const path = usePathname();
  const [small, setSmall] = useState(startSmall);
  const [open, setOpen] = useState(false);
  const [mine, setMine] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const { counts, user, company } = refs;
  const see = (x: Parameters<typeof can>[1]) => can(user.role, x, "View");

  useEffect(() => {
    const show = () => setOpen(true);
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) { setMine(false); setOpen(false); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setMine(false); setOpen(false); } };
    window.addEventListener("loadline:menu", show); document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { window.removeEventListener("loadline:menu", show); document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, []);
  const toggle = () => { document.cookie = `menu=${small ? "" : "small"}; path=/; max-age=31536000; samesite=lax`; setSmall(!small); };

  const groups: [string, Item[]][] = [
    ["", [["/overview", "Overview", "overview"], ["/calendar", "Calendar", "calendar"]]],
    ["Field", [...(see("Rentals") ? [["/rentals", "Rentals", "timer", counts.rentals] as Item] : []), ...(see("Inventory") ? [["/inventory", "Inventory", "box", counts.inventory] as Item] : []), ...(see("AGO tracker") ? [["/ago", "AGO tracker", "fuel"] as Item] : []), ...(see("Backload") ? [["/backload", "Backload", "ship", counts.backload || undefined] as Item] : [])]],
    ["Money", [...(see("Service charges") ? [["/service-charges", "Service charges", "receipt", counts.late || undefined] as Item] : []), ["/contractors", "Contractors", "building"]]],
    ["Records", [["/files", "Files", "folder"], ["/reports", "Reports", "chart"], ["/activity", "Activity log", "history"]]],
    ["Company", [["/team", "Team", "team"], ["/settings", "Settings", "settings"]]],
  ];
  const here = (href: string) => path === href || path.startsWith(href + "/") || (href === "/inventory" && (path.startsWith("/import") || path === "/sync"));
  const saved = online && !waiting.length ? "All changes saved" : online ? `${waiting.length} to send` : `Offline, ${waiting.length} to send`;

  return (
    <div ref={box} className={`side${small ? " small" : ""}${open ? " open" : ""}`} onClick={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
      <div className="brand">
        <span className="logo"><Mark /></span>
        <span className="grow min0"><b>{company.name}</b><span className="s">{company.field}</span></span>
        <button className="toggle" aria-label={small ? "Open menu" : "Shrink menu to icons"} onClick={toggle}><Icon name={small ? "widen" : "shrink"} /></button>
      </div>
      <nav aria-label="Main">
        {groups.map(([group, items]) => (
          <div key={group} style={{ display: "contents" }}>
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
          <form action={signOut} onSubmit={(e) => { if (!online) { e.preventDefault(); toast("Signing out needs a connection"); } else if (waiting.length && !confirm(`${waiting.length === 1 ? "1 change has" : `${waiting.length} changes have`} not been sent. Sign out and lose ${waiting.length === 1 ? "it" : "them"}?`)) e.preventDefault(); else void forget(refs.user.id).catch(() => {}); }} style={{ padding: 0 }}><button style={{ all: "unset", display: "flex", alignItems: "center", gap: 9, width: "100%", height: "100%", padding: "0 8px", cursor: "pointer", boxSizing: "border-box" }}><Icon name="signOut" size={14} />Sign out</button></form>
        </div>
      )}
      <button className="me-row" aria-expanded={mine} aria-label={`${user.name}, ${user.role}. Account menu`} onClick={() => setMine(!mine)}>
        <span className="avatar me">{initials(user.name)}</span><span className="min0"><b>{user.name}</b><span className="s">{user.role}</span></span>
      </button>
    </div>
  );
}
