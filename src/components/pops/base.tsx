"use client";
import { APP_NAME } from "@/lib/app";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Icon } from "../icons";
import { useUnsaved } from "../draft";
import { useMaybeLive } from "../live";
import { closePop } from "../ui";

/** The box every pop-up sits in. Escape and a click outside close it. */
export function Pop({ title, sub, width, className = "", head, children, foot, onSubmit, onClose = closePop }: { onClose?: () => void; title: string; className?: string; sub?: ReactNode; width?: number; head?: ReactNode; children: ReactNode; foot?: ReactNode; onSubmit?: (e: FormEvent) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // On a phone the keyboard stays away until a field is tapped, except in the search.
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); if ((document.activeElement as HTMLElement | null)?.classList.contains("x") || (matchMedia("(pointer: coarse)").matches && !d.classList.contains("search-pop"))) d.focus(); return () => d.close(); }, []);
  const inside = <>
    {head ?? <header><div className="grow"><h2>{title}</h2>{sub && <div className="s">{sub}</div>}</div><button type="button" className="x" aria-label="Close" onClick={onClose}><Icon name="close" /></button></header>}
    <Together />
    {children}
    {foot && <div className="foot">{foot}</div>}
  </>;
  const box = { "--w": `${width ?? 480}px` } as CSSProperties;
  return (
    <dialog ref={ref} tabIndex={-1} className={`veil ${className}`} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}>
      {onSubmit ? <form className="pop" style={box} onSubmit={onSubmit} noValidate>{inside}</form> : <div className="pop" style={box}>{inside}</div>}
    </dialog>
  );
}

/** Says so when someone else has the same thing open. */
function Together() {
  // The owner's pages have pop-ups too, but nobody to share them with.
  const live = useMaybeLive();
  if (!live) return null;
  const { together, refs } = live, names = [...new Set(together.map((x) => (x.user === refs.user.id ? "you, in another tab" : x.name)))];
  if (!names.length) return null;
  return <div className="with" role="status"><i /><span><b>Also open for {names.length > 2 ? `${names[0]} and ${names.length - 1} others` : names.join(" and ")}.</b> You can both carry on. {APP_NAME} asks before anything is overwritten.</span></div>;
}

/** The same checks the server makes. Made here too, so a change that waits offline is not turned down later. */
export function lacks(words: [string, string][], amounts: [number | null, string][] = []): string | null {
  const w = words.find(([v]) => !v.trim());
  if (w) return `Fill in ${w[1]}`;
  const n = amounts.find(([v]) => v !== null && v <= 0);
  return n ? `${n[1]} must be more than zero` : null;
}

type Out = { ok: true } | { ok: false; error: string };
/** A pop-up with a form. It closes once the change is saved, and shows why when it is not. */
export function PopForm({ title, sub, width, submit, cancel = "Cancel", run, children, extra, stay }: {
  title: string; sub?: ReactNode; width?: number; submit: string; cancel?: string; run(): Promise<Out | string | void>; children: ReactNode; extra?: ReactNode; stay?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(""), [typed, setTyped] = useState(false);
  useUnsaved(typed);
  return (
    <Pop title={title} sub={sub} width={width}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true); setError("");
        const out = await run().catch((x: Error) => x.message);
        setBusy(false);
        if (typeof out === "string") setError(out); else if (out && !out.ok) setError(out.error); else if (!stay) closePop();
      }}
      foot={<><span className="error" role="alert">{error}</span>{extra}<button type="button" className="btn" onClick={closePop}>{cancel}</button><button className="btn primary" disabled={busy}>{busy ? "Saving" : submit}</button></>}>
      <div className="body" onChange={() => setTyped(true)}>{children}</div>
    </Pop>
  );
}
export function Gone({ what }: { what: string }) {
  return <Pop title="Not found" foot={<button className="btn primary" onClick={closePop}>Close</button>}><div className="body"><p className="m">This {what} is not here any more. Someone may have changed it.</p></div></Pop>;
}
