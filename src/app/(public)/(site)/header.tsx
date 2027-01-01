"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon, Mark } from "@/components/icons";
import { AREAS } from "@/lib/areas";

const REST: [string, string][] = [["/pricing", "Pricing"], ["/security", "Access and security"], ["/help", "Help"], ["/contact", "Contact"]];

export function SiteHeader({ inside }: { inside: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState<"" | "product" | "all">("");
  const [was, setWas] = useState(path);
  const box = useRef<HTMLElement>(null);
  if (was !== path) { setWas(path); setOpen(""); }
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(""); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(""); box.current?.querySelector<HTMLElement>(`[aria-controls="menu-${open}"]`)?.focus(); } };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", key); };
  }, [open]);
  const flip = (k: "product" | "all") => setOpen(open === k ? "" : k);
  const here = (href: string) => (path === href ? "page" : undefined);
  const areas = AREAS.map((a) => <Link key={a.slug} href={`/product/${a.slug}`} aria-current={here(`/product/${a.slug}`)} onClick={() => setOpen("")}><span className="area-mark"><Icon name={a.icon} size={18} /></span><span><b>{a.name}</b><small>{a.line}</small></span></Link>);
  return (
    <header className="land-top" ref={box}>
      <div className="top-in">
        <Link href="/" className="door-brand" onClick={() => setOpen("")}><Mark size={22} />{APP_NAME}</Link>
        <nav className="top-nav" aria-label="Site">
          <button aria-expanded={open === "product"} aria-controls="menu-product" onClick={() => flip("product")} className={path.startsWith("/product") ? "here" : undefined}>Product<Icon name="down" size={15} /></button>
          {REST.map(([href, text]) => <Link key={href} href={href} aria-current={here(href)}>{text}</Link>)}
        </nav>
        <div className="top-acts">{inside ? <Link className="cta small" href="/overview">Open {APP_NAME}</Link> : <><Link className="top-sign" href="/sign-in">Sign in</Link><Link className="cta small" href="/set-up">Set up your company</Link></>}</div>
        <button className="burger" aria-expanded={open === "all"} aria-controls="menu-all" aria-label={open === "all" ? "Close menu" : "Open menu"} onClick={() => flip("all")}><Icon name={open === "all" ? "close" : "menu"} size={22} /></button>
      </div>
      <div className="mega" id="menu-product" hidden={open !== "product"}>{areas}</div>
      <nav className="sheet-menu" id="menu-all" aria-label="Menu" hidden={open !== "all"}>
        {areas}
        <div className="sheet-rest">{REST.map(([href, text]) => <Link key={href} href={href} aria-current={here(href)} onClick={() => setOpen("")}>{text}</Link>)}</div>
        <div className="ctas">{inside ? <Link className="cta" href="/overview">Open {APP_NAME}</Link> : <><Link className="cta" href="/set-up">Set up your company</Link><Link className="cta ghost" href="/sign-in">Sign in</Link></>}</div>
      </nav>
    </header>
  );
}
