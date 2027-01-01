"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Icon, Mark, type IconName } from "./icons";
import { useLive } from "./live";
import { SignOut } from "./me";
import { initials } from "@/lib/format";
import { can } from "@/lib/roles";
import { roleName, words, type PageKey } from "@/lib/sides";

/** A tablet held upright has no room for the wide menu, so it shows icons there. */
const TIGHT = "(min-width: 701px) and (max-width: 1000px)";
const onTight = (told: () => void) => { const m = matchMedia(TIGHT); m.addEventListener("change", told); return () => m.removeEventListener("change", told); };

type Item = [href: string, label: string, icon: IconName, count?: number];

export const useTight = () => useSyncExternalStore(onTight, () => matchMedia(TIGHT).matches, () => false);

export function Nav({ small: startSmall }: { small: boolean }) {
  const { refs, act, online, waiting } = useLive(), router = useRouter(), [turning, setTurning] = useState(false);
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
  /** A company that does both looks at one side at a time. */
  const turn = async (side: "in" | "out") => { setTurning(true); const r = await act("side.set", { side }, { quiet: true }); if (r.ok) { router.push("/overview"); router.refresh(); } setTurning(false); };
  const toggle = () => { document.cookie = `menu=${small ? "" : "small"}; path=/; max-age=31536000; samesite=lax`; setSmall(!small); };

  const out = refs.side === "out", w = words(refs.side), has = (p: PageKey) => refs.pages.includes(p), row = (show: boolean, ...item: Item): Item[] => (show ? [item] : []);
  const groups: [string, Item[]][] = [
    ["", [["/overview", "Overview", "overview"], ["/calendar", "Calendar", "calendar"]]],
    out ? ["Work", [...row(see("Rentals") && has("equipment"), "/equipment", "Equipment", "tool"), ...row(see("Rentals"), "/rentals", "Hires", "timer", counts.rentals || undefined), ...row(see("Job tickets") && has("tickets"), "/tickets", "Job tickets", "pen"), ...row(see("Service charges") && has("quotes"), "/quotes", "Quotes", "file")]]
      : ["Field", [...row(see("Rentals"), "/rentals", "Hires", "timer", counts.rentals || undefined), ...row(see("Requests") && has("requests"), "/requests", "Requests", "inbox", refs.requests.filter((q) => q.status === "open").length || undefined), ...row(see("Inventory") && has("inventory"), "/inventory", "Inventory", "box", counts.inventory || undefined), ...row(see("AGO tracker") && has("ago"), "/ago", "AGO tracker", "fuel"), ...row(see("Backload") && has("backload"), "/backload", "Backload", "ship", counts.backload || undefined)]],
    ["Money", [...row(see("Service charges"), "/service-charges", w.bills, "receipt", counts.late || undefined), ...row(see("Rentals"), "/savings", out ? "Not billed" : "Savings", "coins"), ...row(!out && see("Service charges") && has("budgets"), "/budgets", "Budgets", "target"), ["/contractors", w.parties, "building"]]],
    ["Records", [["/files", "Files", "folder"], ["/reports", "Reports", "chart"], ["/ask", "Ask", "message"], ["/activity", "Activity log", "history"]]],
    ["Company", [["/team", "Team", "team"], ...row(see("Billing"), "/billing", "Billing", "card"), ["/settings", "Settings", "settings"]]],
  ];
  const here = (href: string) => path === href || (href === "/service-charges" && path.startsWith("/bills/")) || path.startsWith(href + "/") || (href === "/inventory" && path.startsWith("/import"));
  const stuck = waiting.filter((w) => w.state === "conflict").length;
  const saved = online && !waiting.length ? "All changes saved" : online ? (stuck ? `${stuck} to decide` : `${waiting.length} to send`) : `Offline, ${waiting.length} to send`;

  // On a phone the four pages people open most sit at the bottom, with everything else under Menu.
  const quick = ((out ? [["/overview", "Overview", "overview"], ["/rentals", "Hires", "timer", see("Rentals")], ["/service-charges", "Invoices", "receipt", see("Service charges")], ["/tickets", "Tickets", "pen", see("Job tickets") && has("tickets")], ["/equipment", "Equipment", "tool", see("Rentals")], ["/contractors", "Clients", "building"]]
    : [["/overview", "Overview", "overview"], ["/rentals", "Hires", "timer", see("Rentals")], ["/inventory", "Inventory", "box", see("Inventory") && has("inventory")], ["/ago", "AGO", "fuel", see("AGO tracker") && has("ago")], ["/backload", "Backload", "ship", see("Backload") && has("backload")], ["/service-charges", "Bills", "receipt", see("Service charges")], ["/contractors", "Contractors", "building"], ["/files", "Files", "folder"]]) as [string, string, IconName, boolean?][]).filter((x) => x[3] !== false).slice(0, 4);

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
      {refs.sides.length > 1 && (small
        ? <button className="item turn" disabled={turning} aria-label={`Show the ${words(out ? "in" : "out").side.toLowerCase()} side`} onClick={() => void turn(out ? "in" : "out")}><Icon name="swap" /><span className="tip" aria-hidden="true">{out ? "We hire" : "We hire out"}</span></button>
        : <div className="seg sides" role="group" aria-label="Which side to show">{(["in", "out"] as const).map((k) => <button key={k} aria-pressed={refs.side === k} disabled={turning} onClick={() => refs.side !== k && void turn(k)}>{k === "in" ? "We hire" : "We hire out"}</button>)}</div>)}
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
        <span className="avatar you">{initials(user.name)}</span><span className="min0"><b>{user.name}</b><span className="s">{roleName(user.role, refs.side)}</span></span>
      </button>
    </div>
  </>;
}
