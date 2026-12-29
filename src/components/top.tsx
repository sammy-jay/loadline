"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icons";
import { useRefs } from "./live";
import { openPop } from "./ui";
import { plural } from "@/lib/format";

export function Top({ title, sub, crumb, children }: { title: string; sub?: ReactNode; crumb?: [string, string]; children?: ReactNode }) {
  const { alerts, unread } = useRefs();
  return (
    <header className="top">
      <button className="menu-open" aria-label="Open menu" onClick={() => window.dispatchEvent(new Event("loadline:menu"))}><Icon name="menu" size={18} /></button>
      {crumb && <><Link href={crumb[1]} className="crumb">{crumb[0]}</Link><span className="crumb-line" aria-hidden="true">/</span></>}
      <h1>{title}</h1><span className="sub">{sub}</span><span className="grow" />
      <button className="search-btn" onClick={() => openPop("search")}><Icon name="search" size={14} />Search<kbd>Ctrl K</kbd></button>
      <button className="bell" aria-label={plural(alerts.length, "alert")} onClick={() => openPop("alerts")}><Icon name="bell" size={13} />{unread && <i />}</button>
      {children}
    </header>
  );
}
