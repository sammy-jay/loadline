"use client";
import { useState, type ReactNode } from "react";
import { useUnsaved } from "@/components/draft";
import { Pop } from "@/components/pops/base";

type Out = { ok: true } | { ok: false; error: string };
/** A pop-up with a form or a question. It closes once the change is saved, and shows why when it is not. */
export function OwnerForm({ title, sub, submit, danger, ready = true, onClose, run, children }: { title: string; sub?: ReactNode; submit: string; danger?: boolean; ready?: boolean; onClose(): void; run(): Promise<Out | string>; children: ReactNode }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [typed, setTyped] = useState(false);
  useUnsaved(typed);
  return (
    <Pop title={title} sub={sub} onClose={onClose}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !ready) return;
        setBusy(true); setError("");
        const out = await run();
        setBusy(false);
        if (typeof out === "string") setError(out); else if (!out.ok) setError(out.error); else onClose();
      }}
      foot={<><span className="error" role="alert">{error}</span><button type="button" className="btn" onClick={onClose}>Cancel</button><button className={`btn ${danger ? "stop" : "primary"}`} disabled={busy || !ready}>{busy ? "One moment" : submit}</button></>}>
      <div className="body" onChange={() => setTyped(true)}>{children}</div>
    </Pop>
  );
}
