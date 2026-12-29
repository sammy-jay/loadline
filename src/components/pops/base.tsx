"use client";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Icon } from "../icons";
import { closePop } from "../ui";

/** The box every pop-up sits in. Escape and a click outside close it. */
export function Pop({ title, sub, width, head, children, foot, onSubmit }: { title: string; sub?: ReactNode; width?: number; head?: ReactNode; children: ReactNode; foot?: ReactNode; onSubmit?: (e: FormEvent) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); if ((document.activeElement as HTMLElement | null)?.classList.contains("x")) d.focus(); return () => d.close(); }, []);
  const inside = <>
    {head ?? <header><div className="grow"><h2>{title}</h2>{sub && <div className="s">{sub}</div>}</div><button type="button" className="x" aria-label="Close" onClick={closePop}><Icon name="close" /></button></header>}
    {children}
    {foot && <div className="foot">{foot}</div>}
  </>;
  const box = { "--w": `${width ?? 480}px` } as CSSProperties;
  return (
    <dialog ref={ref} tabIndex={-1} className="veil" aria-label={title} onCancel={(e) => { e.preventDefault(); closePop(); }} onMouseDown={(e) => e.target === ref.current && closePop()}>
      {onSubmit ? <form className="pop" style={box} onSubmit={onSubmit} noValidate>{inside}</form> : <div className="pop" style={box}>{inside}</div>}
    </dialog>
  );
}

type Out = { ok: true } | { ok: false; error: string };
/** A pop-up with a form. It closes once the change is saved, and shows why when it is not. */
export function PopForm({ title, sub, width, submit, cancel = "Cancel", run, children, extra, stay }: {
  title: string; sub?: ReactNode; width?: number; submit: string; cancel?: string; run(): Promise<Out | string | void>; children: ReactNode; extra?: ReactNode; stay?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
      <div className="body">{children}</div>
    </Pop>
  );
}
export function Gone({ what }: { what: string }) {
  return <Pop title="Not found" foot={<button className="btn primary" onClick={closePop}>Close</button>}><div className="body"><p className="m">This {what} is not here any more. Someone may have changed it.</p></div></Pop>;
}
