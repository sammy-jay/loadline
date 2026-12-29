"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Refs } from "@/data/shell";
import { forgetCopy, kept, queue, type Waiting } from "@/lib/offline";
import { local } from "@/lib/dates";

type Describe = { title: string; sub?: string; where: string };
type Opts = { done?: string | ((r: never) => string); describe?: Describe; quiet?: boolean };
type Live = {
  refs: Refs; clock(): Date; online: boolean; since: string | null; savedAt: string | null; waiting: Waiting[];
  act<T = unknown>(action: string, payload: unknown, opts?: Opts): Promise<{ ok: true; result: T; queued?: boolean; mail?: string } | { ok: false; error: string; status: number; data?: unknown }>;
  upload(file: File, meta: Record<string, unknown>, describe: Describe, progress?: (n: number) => void): Promise<{ ok: boolean; error?: string; queued?: boolean; id?: number }>;
  flush(): Promise<void>; settle(id: string): Promise<void>; save(): Promise<void>;
  toast(text: string): void;
};
const Ctx = createContext<Live | null>(null);
export const useLive = () => useContext(Ctx)!;
export const useRefs = () => useLive().refs;

/** These may wait on this computer until the connection is back. */
export const OFFLINE_OK = new Set(["stock.add", "stock.issue", "stock.count", "stock.repaired", "ago.in", "ago.dip", "ago.log", "backload.addLine", "backload.step"]);
const NO_LINK = "This needs a connection. Try again when you are back online.";

async function post(action: string, payload: unknown, clientId: string, madeAt: string) {
  const r = await fetch("/api/do", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, payload, clientId, madeAt }) });
  return { status: r.status, body: await r.json().catch(() => ({ error: "Something went wrong on our side" })) };
}
function sendFile(file: Blob, name: string, meta: unknown, clientId: string, madeAt: string, progress?: (n: number) => void): Promise<{ status: number; body: { error?: string; result?: { id: number } } }> {
  return new Promise((ok, no) => {
    const form = new FormData();
    form.set("file", file, name); form.set("meta", JSON.stringify(meta)); form.set("clientId", clientId); form.set("madeAt", madeAt);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/files");
    x.upload.onprogress = (e) => e.lengthComputable && progress?.(e.loaded / e.total);
    x.onload = () => { let body = {}; try { body = JSON.parse(x.responseText); } catch { body = { error: "Something went wrong on our side" }; } ok({ status: x.status, body }); };
    x.onerror = () => no(new Error("offline"));
    x.send(form);
  });
}

export function LiveProvider({ refs, children }: { refs: Refs; children: ReactNode }) {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [since, setSince] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flushing = useRef(false);
  const me = refs.user.id;

  const clock = useCallback(() => (refs.demo ? new Date(refs.now) : new Date()), [refs.demo, refs.now]);
  const toast = useCallback((text: string) => { clearTimeout(timer.current); setNote(text); timer.current = setTimeout(() => setNote(null), 5000); }, []);
  const reload = useCallback(async () => setWaiting((await queue.all()).filter((w) => w.userId === me)), [me]);
  const lost = useCallback(() => { setOnline(false); setSince((x) => x ?? local(clock()).time); }, [clock]);

  const save = useCallback(async () => {
    const [site, days] = await Promise.all([kept.get<string>("site"), kept.get<string>("days")]);
    const r = await fetch(`/api/snapshot?site=${site ?? "all"}&days=${days ?? "30"}`).catch(() => null);
    if (!r?.ok) return;
    const at = local(clock()).time;
    await kept.put("snapshot", await r.json()); await kept.put("savedAt", at);
    setSavedAt(at);
  }, [clock]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    let sent = 0;
    try {
      const mine = (await queue.all()).filter((x) => x.userId === me && x.state === "waiting");
      if (!mine.length) await fetch("/icon.svg", { method: "HEAD", cache: "no-store" });
      for (const w of mine) {
        const r = w.kind === "file" ? await sendFile(w.file!, w.fileName!, w.payload, w.id, w.madeAt) : await post(w.action, w.payload, w.id, w.madeAt);
        const body = r.body as { error?: string; data?: Waiting["conflict"] };
        if (r.status < 300) { await queue.drop(w.id); sent++; }
        else if (r.status === 401 || r.status >= 500) break;
        else await queue.put({ ...w, state: body.data?.kind === "count" ? "conflict" : "refused", error: body.error, conflict: body.data });
      }
      setOnline(true); setSince(null);
    } catch { lost(); }
    flushing.current = false;
    await reload();
    if (sent) { toast(sent === 1 ? "1 change was sent" : `${sent} changes were sent`); router.refresh(); }
  }, [lost, me, reload, router, toast]);

  useEffect(() => {
    void (async () => {
      // A copy saved for someone else is never shown to the next person on this computer.
      if (((await kept.get<number>("user")) ?? me) !== me) await forgetCopy();
      await kept.put("user", me);
      const v = await kept.get<string>("savedAt"); if (v) setSavedAt(v);
      await reload();
      if (navigator.onLine) { void save(); void flush(); } else lost();
      if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
      await navigator.serviceWorker.register("/sw.js");
      const last = (await kept.get<number>("pagesAt")) ?? 0;
      if (!navigator.onLine || Date.now() - last < 15 * 60000) return;
      (await navigator.serviceWorker.ready).active?.postMessage("keep-pages");
      await kept.put("pagesAt", Date.now());
    })().catch(() => {});
    const up = () => void flush();
    window.addEventListener("online", up); window.addEventListener("offline", lost);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", lost); };
  }, [flush, lost, reload, save]);
  // While offline, look for the connection again every 30 seconds.
  useEffect(() => { if (online) return; const t = setInterval(() => navigator.onLine && void flush(), 30000); return () => clearInterval(t); }, [online, flush]);

  const live = useMemo<Live>(() => ({
    refs, clock, online, since, savedAt, waiting, flush, save, toast,
    async act(action, payload, opts = {}) {
      const id = crypto.randomUUID(), madeAt = clock().toISOString();
      try {
        const { status, body } = await post(action, payload, id, madeAt);
        if (status < 300) {
          if (!opts.quiet) toast(typeof opts.done === "function" ? opts.done(body.result as never) : opts.done ?? "Saved");
          router.refresh();
          return { ok: true, result: body.result, mail: body.mail };
        }
        if (status === 401) window.location.assign("/sign-in");
        return { ok: false, error: body.error ?? "Something went wrong", status, data: body.data };
      } catch {
        lost();
        if (!OFFLINE_OK.has(action) || !opts.describe) return { ok: false, error: NO_LINK, status: 0 };
        await queue.put({ id, userId: me, kind: "do", action, payload, madeAt, sub: "", ...opts.describe, by: refs.user.name, bytes: JSON.stringify(payload).length, state: "waiting" });
        await reload();
        toast("Saved on this computer. It is sent when you are back online.");
        return { ok: true, result: null as never, queued: true };
      }
    },
    async upload(file, meta, describe, progress) {
      const id = crypto.randomUUID(), madeAt = clock().toISOString();
      try {
        const r = await sendFile(file, file.name, meta, id, madeAt, progress);
        return r.status < 300 ? { ok: true, id: r.body.result?.id } : { ok: false, error: r.body.error };
      } catch {
        lost();
        await queue.put({ id, userId: me, kind: "file", action: "file.add", payload: meta, madeAt, sub: "", ...describe, by: refs.user.name, bytes: file.size, file, fileName: file.name, state: "waiting" });
        await reload();
        return { ok: true, queued: true };
      }
    },
    async settle(id) { await queue.drop(id); await reload(); },
  }), [refs, clock, online, since, savedAt, waiting, flush, save, toast, router, lost, me, reload]);

  return <Ctx.Provider value={live}>{children}<div aria-live="polite">{note && <div className="toast" role="status">{note}<button onClick={() => setNote(null)}>Close</button></div>}</div></Ctx.Provider>;
}
