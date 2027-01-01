"use client";
import { useRef, useState } from "react";
import type { ReadInvoice, ReadWaybill } from "@/ai/read";
import { useLive } from "./live";

type Out<T> = { ok: true; data: T } | { ok: false; error: string };
/** Asks the assistant. It only ever gives something back to look at. */
export async function callAi<T>(what: "ask" | "write" | "read", body: object | FormData): Promise<Out<T>> {
  try {
    const form = body instanceof FormData, r = await fetch(`/api/ai/${what}`, { method: "POST", ...(form ? { body } : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }), data = await r.json().catch(() => null);
    return r.ok && data ? { ok: true, data } : { ok: false, error: data?.error ?? "The assistant did not answer. You can still do it by hand." };
  } catch { return { ok: false, error: "The assistant needs a connection. You can still do it by hand." }; }
}

/** Writes a text into a field. What was there before can be put back. */
export function Draft({ kind, id, note, firm, label = "Write it for me", had, onText }: { kind: "off-hire" | "chase" | "dispute" | "message" | "explain" | "week"; id?: number; note?: string; firm?: boolean; label?: string; /** What is in the field now. */ had?: string; onText(t: string): void }) {
  const { refs, online } = useLive(), [busy, setBusy] = useState(false), [error, setError] = useState(""), [old, setOld] = useState<string | null>(null);
  if (!refs.ai) return null;
  const go = async () => {
    setBusy(true); setError("");
    const r = await callAi<{ text: string }>("write", { kind, id, note, firm });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    if (had !== undefined) setOld(had);
    onText(r.data.text);
  };
  return <div className="assist"><button type="button" className="btn" disabled={busy || !online} onClick={() => void go()}>{busy ? "Writing" : label}</button>
    {old !== null && !busy && <button type="button" className="link" onClick={() => { onText(old); setOld(null); }}>Put mine back</button>}
    {old !== null && !error && <span className="s">Check it before you send it.</span>}{error && <p className="error" role="alert">{error}</p>}</div>;
}

/** Large photos are made smaller first, so they also go through on a slow line. */
async function smaller(file: File): Promise<File> {
  if (!/^image\//.test(file.type) || file.size < 2.5e6) return file;
  try {
    const pic = await createImageBitmap(file), k = Math.min(1, 2400 / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
    c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k); c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" }) : file;
  } catch { return file; }
}
type Papers = { invoice: ReadInvoice; waybill: ReadWaybill };
/** Reads a paper to fill in the form it stands in. The paper stays open to compare with, and is kept with the record once that is saved. */
export function ReadPaper<K extends keyof Papers>({ kind, onRead }: { kind: K; onRead(r: Papers[K], file: File): void }) {
  const { refs, online } = useLive(), pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState<{ url: string; name: string; r: Papers[K] } | null>(null);
  if (!refs.ai) return null;
  const read = async (raw?: File) => {
    if (!raw) return;
    setBusy(true); setError("");
    const file = await smaller(raw), form = new FormData();
    form.set("file", file); form.set("kind", kind);
    const r = await callAi<Papers[K]>("read", form);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDone((was) => { if (was) URL.revokeObjectURL(was.url); return { url: URL.createObjectURL(file), name: file.name, r: r.data }; });
    onRead(r.data, file);
  };
  const pages = done ? Object.entries(done.r.pages) : [];
  return <div className="read-paper">
    <input ref={pick} type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = ""; }} />
    <button type="button" className="btn" disabled={busy || !online} onClick={() => pick.current?.click()}>{busy ? `Reading the ${kind}` : done ? "Read another file" : `Fill in from a PDF or photo`}</button>
    {error && <p className="error" role="alert">{error}</p>}
    {done && !busy && <div className={`note${done.r.unclear.length ? " yellow" : ""}`} role="status"><b className="b">Check every field against <a href={done.url} target="_blank" rel="noreferrer">{done.name}</a>.</b>{pages.some(([, p]) => p > 1) && <> {pages.map(([k, p]) => `${k} is on page ${p}`).join(", ")}.</>}{done.r.unclear.length > 0 && <> Not clear: {done.r.unclear.join(", ").toLowerCase()}.</>}</div>}
  </div>;
}
