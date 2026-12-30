"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useId, useMemo, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import type { ShowIn } from "@/lib/format";

export type Tone = "red" | "yellow" | "green" | "blue" | "grey";
export const Pill = ({ tone = "grey", children }: { tone?: Tone; children: ReactNode }) => <span className={`pill ${tone}`}>{children}</span>;

/** Opens a pop-up without leaving the page. The address changes, so it can be shared and works offline. */
export function openPop(m: string, params: Record<string, string | number | undefined> = {}) {
  const u = new URL(window.location.href);
  for (const k of ["m", "id", "to", "file"]) u.searchParams.delete(k);
  u.searchParams.set("m", m);
  for (const [k, v] of Object.entries(params)) if (v !== undefined) u.searchParams.set(k, String(v));
  window.history.pushState(null, "", u);
}
export function closePop() {
  const u = new URL(window.location.href);
  for (const k of ["m", "id", "to", "file"]) u.searchParams.delete(k);
  window.history.replaceState(null, "", u);
}
type PopLinkProps = { m: string; id?: number | string; to?: string; className?: string; children: ReactNode; "aria-label"?: string };
export function PopLink({ m, id, to, className = "link", children, ...rest }: PopLinkProps) {
  const q = new URLSearchParams({ m, ...(id !== undefined ? { id: String(id) } : {}), ...(to ? { to } : {}) });
  return <a {...rest} className={className} href={`?${q}`} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); openPop(m, { id, to }); }}>{children}</a>;
}

export const Kpi = ({ label, value, note, bad }: { label: string; value: ReactNode; note?: ReactNode; bad?: boolean }) => (
  <div><div className="s">{label}</div><div className="v"><b className={bad ? "red" : undefined}>{value}</b><span className="s">{note}</span></div></div>
);
export const KV = ({ k, children }: { k: ReactNode; children: ReactNode }) => <div className="kv"><span>{k}</span><span>{children}</span></div>;
export const Log = ({ when, hollow, children }: { when: string; hollow?: boolean; children: ReactNode }) => (
  <div className="log"><time>{when}</time><i className={hollow ? "hollow" : undefined} /><span>{children}</span></div>
);
export const Head = ({ title, children }: { title: string; children?: ReactNode }) => <div className="h"><h2>{title}</h2>{children}</div>;
export const I = ({ name, tone, size }: { name: IconName; tone?: string; size?: number }) => <span className={`i ${tone ?? ""}`}><Icon name={name} size={size} /></span>;

export function Tabs<K extends string>({ value, onPick, items, children }: { value: K; onPick(k: K): void; items: [K, string, number?][]; children?: ReactNode }) {
  return (
    <section className="tabs">
      <div className="tab-list">{items.map(([k, label, n]) => <button key={k} className="tab" aria-pressed={k === value} onClick={() => onPick(k)}>{label}{n !== undefined && <span className="s">{n}</span>}</button>)}</div>
      <span className="grow" />
      <div className="tab-tools">{children}</div>
    </section>
  );
}
export function Find({ label, value, onChange, width, style }: { label: string; value: string; onChange(v: string): void; width?: number; style?: CSSProperties }) {
  return <label className="find" style={{ ...(width ? { flexBasis: width } : {}), ...style }}><Icon name="search" size={14} /><input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} /></label>;
}
export function Seg<K extends string>({ value, onPick, items, label }: { value: K; onPick(k: K): void; items: [K, string][]; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{items.map(([k, text]) => <button type="button" key={k} aria-pressed={k === value} onClick={() => onPick(k)}>{text}</button>)}</div>;
}
/** Which currency money is shown in. */
export const CurrencySeg = ({ value, onPick }: { value: ShowIn; onPick(v: ShowIn): void }) => (
  <select className="input low auto" aria-label="Show money in" value={value} onChange={(e) => onPick(e.target.value as ShowIn)}><option value="billed">As billed</option><option value="USD">In dollars</option><option value="NGN">In naira</option></select>
);

/** Keeps a choice in the address, so a reload or a shared link shows the same view. */
export function useChoice<K extends string>(key: string, first: K): [K, (v: K) => void] {
  const q = useSearchParams();
  // An open pop-up uses the same address for its own id.
  const there = q.get("m") && key === "id" ? null : (q.get(key) as K | null);
  const [v, set] = useState<K>(there ?? first);
  const [seen, setSeen] = useState(there);
  if (seen !== there) { setSeen(there); if (there !== null || key !== "id") set(there ?? first); }
  const pick = useCallback((x: K) => {
    set(x);
    const u = new URL(window.location.href);
    if (x === first || !x) u.searchParams.delete(key); else u.searchParams.set(key, x);
    window.history.replaceState(null, "", u);
  }, [first, key]);
  return [v, pick];
}
/** True when every word typed is found in one of the fields. */
export const matches = (typed: string, ...fields: (string | null | undefined)[]) => {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
};
export function Mark({ text, find }: { text: string; find: string }) {
  const n = find ? text.toLowerCase().indexOf(find.toLowerCase()) : -1;
  if (n < 0) return <>{text}</>;
  return <>{text.slice(0, n)}<mark>{text.slice(n, n + find.length)}</mark>{text.slice(n + find.length)}</>;
}
/** A row that opens its record in the side panel. */
export function PickRow({ on, onPick, children }: { on: boolean; onPick(): void; children: ReactNode }) {
  return <tr className={`go${on ? " on" : ""}`} onClick={(e) => { if (!(e.target as HTMLElement).closest("a,button,input,select")) onPick(); }}>{children}</tr>;
}
export function Field({ label, children, ...rest }: { label: string; children?: ReactNode } & Omit<ComponentProps<"input">, "children">) {
  return <label className="field">{label}{children ?? <input type="text" className="input" {...rest} />}</label>;
}
export function Pick({ label, options, ...rest }: { label: string; options: (string | [string | number, string])[] } & ComponentProps<"select">) {
  return <label className="field">{label}<select className="input" {...rest}>{options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>))}</select></label>;
}
/** Suggests names already in use while still letting people type a new one. */
export function Suggest({ label, options, ...rest }: { label: string; options: string[] } & ComponentProps<"input">) {
  const list = useId();
  const unique = useMemo(() => [...new Set(options)], [options]);
  return <label className="field">{label}<input type="text" className="input" list={list} autoComplete="off" {...rest} /><datalist id={list}>{unique.map((o) => <option key={o} value={o} />)}</datalist></label>;
}
export const LinkBtn = (p: ComponentProps<typeof Link>) => <Link {...p} className={`btn ${p.className ?? ""}`} />;
export const Empty = ({ title, icon, children }: { title: string; icon?: IconName; children?: ReactNode }) => (
  <div className="empty"><span className="empty-mark"><Icon name={/ match(es)? /.test(`${title} `) ? "search" : icon ?? "check"} size={20} /></span><b>{title}</b>{children}</div>
);
