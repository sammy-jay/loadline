"use client";
import { APP_NAME } from "@/lib/app";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { Icon, type IconName } from "@/components/icons";

export type Shown = { slug: string; name: string; icon: IconName; line: string; lead: string; alt: string; shot: StaticImageData; phone: StaticImageData };

/** Pick a part of the product and see its real page. */
export function Explorer({ items }: { items: Shown[] }) {
  const [at, set] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const key = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = (at + step + items.length) % items.length;
    set(n); tabs.current[n]?.focus();
  };
  const now = items[at];
  return (
    <div className="explorer">
      <div className="ex-tabs" role="tablist" aria-label={`Parts of ${APP_NAME}`} onKeyDown={key}>
        {items.map((x, n) => <button key={x.slug} ref={(el) => { tabs.current[n] = el; }} role="tab" id={`tab-${x.slug}`} aria-selected={n === at} aria-controls="ex-panel" tabIndex={n === at ? 0 : -1} onClick={() => set(n)}><Icon name={x.icon} size={20} /><span><b>{x.name}</b><small>{x.line}</small></span></button>)}
      </div>
      <div className="ex-panel" role="tabpanel" id="ex-panel" aria-labelledby={`tab-${now.slug}`}>
        <div className="ex-shot wide-shot">{items.map((x, n) => <Image key={x.slug} src={x.shot} alt={n === at ? x.alt : ""} aria-hidden={n !== at} className={n === at ? "on" : undefined} sizes="(max-width: 700px) 0px, (max-width: 1000px) 92vw, 860px" />)}</div>
        <div className="ex-shot phone-shot">{items.map((x, n) => <Image key={x.slug} src={x.phone} alt={n === at ? `${x.name} in ${APP_NAME}, on a phone.` : ""} aria-hidden={n !== at} className={n === at ? "on" : undefined} sizes="(max-width: 700px) 290px, 0px" />)}</div>
        <p>{now.lead} <Link href={`/product/${now.slug}`}>More about {now.name === "AGO tracker" ? "the AGO tracker" : now.name.toLowerCase()}</Link></p>
      </div>
    </div>
  );
}
