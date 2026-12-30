"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "./icons";
import { useRefs } from "./live";
import { Here } from "./here";
import { Me } from "./me";
import { openPop } from "./ui";
import { plural } from "@/lib/format";

export function Top({ title, sub, crumb, children }: { title: string; sub?: ReactNode; crumb?: [string, string]; children?: ReactNode }) {
  const { alerts, unread } = useRefs();
  return (
    <header className="top">
      <div className="top-row">
        {crumb && <Link href={crumb[1]} className="back ph" aria-label={`Back to ${crumb[0].toLowerCase()}`}><Icon name="left" size={20} /></Link>}
        {crumb && <><Link href={crumb[1]} className="crumb wide-only">{crumb[0]}</Link><span className="crumb-line wide-only" aria-hidden="true">/</span></>}
        <div className="titles"><h1>{title}</h1>{sub && <span className="sub">{sub}</span>}</div><span className="grow" />
        <button className="search-btn" aria-label="Search" onClick={() => openPop("search")}><Icon name="search" size={14} /><span>Search</span><kbd>Ctrl K</kbd></button>
        <button className="bell" aria-label={plural(alerts.length, "alert")} onClick={() => openPop("alerts")}><Icon name="bell" size={15} />{unread && <i />}</button>
        <div className="top-who"><Here /><Me /></div>
      </div>
      <div className="top-acts-row">{children}</div>
    </header>
  );
}
