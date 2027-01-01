"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { QueryCache, QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "./icons";
import { ClashBox, type Answer } from "./clash";
import { useUnsaved } from "./draft";
import { TAB, useStream } from "./stream";
import type { Refs } from "@/data/shell";
import type { Ask, Seen, ViewName } from "@/data/views";
import type { Someone } from "@/lib/hub";
import { forgetCopy, kept, queue, type Waiting } from "@/lib/offline";
import { local } from "@/lib/dates";
import { pageOf, doing } from "@/lib/places";
import { unpack } from "@/lib/pack";
import type { Clash } from "@/lib/same";

type Describe = { title: string; sub?: string; where: string };
type Opts = {
  done?: string | ((r: never) => string); describe?: Describe; quiet?: boolean;
  /** What the fields held when the person started. With it, two people can change the same record and neither loses anything. */
  was?: Record<string, unknown>;
};
type NoteTone = "good" | "wait" | "bad";
type Done<T> = { ok: true; result: T; queued?: boolean; mail?: "kept" | "waiting"; /** Resolves once the page shows the change. */ fresh: Promise<void> } | { ok: false; error: string; status: number; data?: unknown };
type Live = {
  refs: Refs; clock(): Date; online: boolean; since: string | null; savedAt: string | null; waiting: Waiting[];
  /** Everyone else who has the app open, and those with the same form open. */
  others: Someone[]; together: Someone[];
  /** The newest change this tab knows about. */
  rev(): number;
  /** Reads the open page again. */
  refresh(): Promise<void>;
  act<T = unknown>(action: string, payload: unknown, opts?: Opts): Promise<Done<T>>;
  upload(file: File, meta: Record<string, unknown>, describe: Describe, progress?: (n: number) => void): Promise<{ ok: boolean; error?: string; queued?: boolean; id?: number }>;
  flush(): Promise<void>; settle(id: string): Promise<void>; save(): Promise<void>;
  /** Asks which values to keep for a change that waited while someone else changed the same thing. */
  resolve(id: string): Promise<void>;
  toast(text: string, tone?: NoteTone): void;
};
const Ctx = createContext<Live | null>(null);
export const useLive = () => useContext(Ctx)!;
export const useMaybeLive = () => useContext(Ctx);
export const useRefs = () => useLive().refs;

/** These may wait on this computer until the connection is back. */
export const OFFLINE_OK = new Set(["stock.add", "stock.issue", "stock.count", "stock.repaired", "ago.in", "ago.dip", "ago.log", "backload.addLine", "backload.step"]);
const NO_LINK = "This needs a connection. Try again when you are back online.", BROKEN = "Something went wrong on our side";

type Sent = { status: number; body: { error?: string; data?: { kind?: string }; result?: unknown; rev?: number; mail?: "kept" | "waiting" } };
/** The server was not reached, or something in front of it answered. Nothing is known about the change, so it is sent again with the same number. */
const away = (status: number) => status === 502 || status === 503 || status === 504;
const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
async function sure(send: () => Promise<Sent>): Promise<Sent> {
  const once = async () => { const r = await send(); if (away(r.status) && !r.body.error) throw new Error("away"); return r; };
  try { return await once(); } catch (e) { if (!navigator.onLine) throw e; await pause(700); return once(); }
}
async function post(x: { action: string; payload: unknown; clientId: string; madeAt: string; was?: Record<string, unknown>; take?: string[] }): Promise<Sent> {
  const r = await fetch("/api/do", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(x) });
  return { status: r.status, body: await r.json().catch(() => (away(r.status) ? {} : { error: BROKEN })) };
}
function sendFile(file: Blob, name: string, meta: unknown, clientId: string, madeAt: string, progress?: (n: number) => void): Promise<Sent> {
  return new Promise((ok, no) => {
    const form = new FormData();
    form.set("file", file, name); form.set("meta", JSON.stringify(meta)); form.set("clientId", clientId); form.set("madeAt", madeAt);
    const x = new XMLHttpRequest();
    x.open("POST", "/api/files");
    x.upload.onprogress = (e) => e.lengthComputable && progress?.(e.loaded / e.total);
    x.onload = () => { let body = {}; try { body = JSON.parse(x.responseText); } catch { body = away(x.status) ? {} : { error: BROKEN }; } ok({ status: x.status, body }); };
    x.onerror = () => no(new Error("offline"));
    x.send(form);
  });
}

class NotRead extends Error { constructor(public status: number, public area?: string) { super(`The page was not read, ${status}`); } }
async function read<K extends ViewName>(name: K, q: Ask, signal?: AbortSignal): Promise<Seen<K>> {
  const want = new URLSearchParams(Object.entries(q).filter((x): x is [string, string] => x[1] !== undefined));
  const r = await fetch(`/api/view/${name}?${want}`, { signal, cache: "no-store" });
  if (!r.ok) throw new NotRead(r.status, ((await r.json().catch(() => ({}))) as { area?: string }).area);
  return unpack(await r.text()) as Seen<K>;
}
/** One page's records. Starts with what the server sent along, and is read again whenever something changes. */
export function useView<K extends ViewName>(name: K, q: Ask, first: Seen<K>) {
  const client = useQueryClient(), text = JSON.stringify(q);
  const key = useMemo(() => ["view", name, text], [name, text]);
  const { data, error } = useQuery<Seen<K>, NotRead>({ queryKey: key, queryFn: ({ signal }) => read(name, q, signal), initialData: first });
  useEffect(() => { client.setQueryData<Seen<K>>(key, (had) => (!had || had.rev <= first.rev ? first : had)); }, [client, key, first]);
  return { seen: data.rev >= first.rev ? data : first, error, key };
}

/** The records of another page, for a pop-up that needs them. Nothing until they are read. */
export function usePart<K extends ViewName>(name: K, q: Ask = {}) {
  const text = JSON.stringify(q);
  const { data } = useQuery<Seen<K>, NotRead>({ queryKey: ["view", name, text], queryFn: ({ signal }) => read(name, q, signal) });
  return data?.data;
}

export function LiveProvider({ first, children }: { first: Seen<"shell">; children: ReactNode }) {
  const failed = useRef<(e: NotRead) => void>(() => {});
  const [client] = useState(() => new QueryClient({
    queryCache: new QueryCache({ onError: (e) => failed.current(e as NotRead) }),
    // The app says when something changed, so nothing goes stale by itself.
    defaultOptions: { queries: { staleTime: Infinity, gcTime: 600000, networkMode: "always", refetchOnWindowFocus: false, refetchOnReconnect: false, retry: (n, e) => ((e as NotRead).status ?? 500) >= 500 && n < 2, retryDelay: 800 } },
  }));
  return <QueryClientProvider client={client}><Provider first={first} failed={failed}>{children}</Provider></QueryClientProvider>;
}

function Provider({ first, failed, children }: { first: Seen<"shell">; failed: { current: (e: NotRead) => void }; children: ReactNode }) {
  const router = useRouter(), client = useQueryClient(), path = usePathname(), q = useSearchParams();
  const { seen: { data: refs } } = useView("shell", {}, first);
  const [online, setOnline] = useState(true);
  const [since, setSince] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Waiting[]>([]);
  const [note, setNote] = useState<{ text: string; tone: NoteTone; n: number } | null>(null);
  const [sending, setSending] = useState(0);
  const [clashes, setClashes] = useState<{ clash: Clash; done(a: Answer | null): void }[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const flushing = useRef(false), latest = useRef(first.rev), copied = useRef(0);
  const me = refs.user.id, myName = refs.user.name;

  const clock = useCallback(() => new Date(), []);
  const toast = useCallback((text: string, tone: NoteTone = "good") => { clearTimeout(timer.current); setNote((was) => ({ text, tone, n: (was?.n ?? 0) + 1 })); timer.current = setTimeout(() => setNote(null), 5000); }, []);
  const reload = useCallback(async () => setWaiting((await queue.all()).filter((w) => w.userId === me)), [me]);
  const lost = useCallback(() => { setOnline(false); setSince((x) => x ?? local(new Date()).time); }, []);
  const refresh = useCallback(async () => { clearTimeout(soon.current); soon.current = undefined; await client.invalidateQueries({ queryKey: ["view"] }); }, [client]);
  /** Several changes close together are read in one go. */
  const heard = useCallback((rev: number) => {
    if (rev <= latest.current) return;
    latest.current = rev;
    soon.current ??= setTimeout(() => void refresh(), 120);
  }, [refresh]);
  const ask = useCallback((clash: Clash) => new Promise<Answer | null>((done) => setClashes((x) => [...x, { clash, done }])), []);
  const busy = useCallback(async <T,>(run: () => Promise<T>) => { setSending((n) => n + 1); try { return await run(); } finally { setSending((n) => n - 1); } }, []);
  useUnsaved(sending > 0);

  const save = useCallback(async () => {
    copied.current = Date.now();
    const [site, days] = await Promise.all([kept.get<string>("site"), kept.get<string>("days")]);
    const r = await fetch(`/api/snapshot?site=${site ?? "all"}&days=${days ?? "30"}`).catch(() => null);
    if (!r?.ok) return;
    const at = local(new Date()).time;
    await kept.put("snapshot", await r.json()); await kept.put("savedAt", at);
    setSavedAt(at);
  }, []);

  /** Sends one change, asking what to keep each time someone else turns out to have changed the same field. */
  const settleAndSend = useCallback(async (x: Omit<Parameters<typeof post>[0], "clientId">, id: string, known?: Clash): Promise<Sent | null> => {
    let { was, take = [] } = x, clash = known, clientId = id;
    for (;;) {
      if (clash) {
        const answer = await ask(clash);
        if (!answer) return null;
        was = { ...was, ...Object.fromEntries(clash.fields.map((f) => [f.key, f.now])) };
        take = [...new Set([...take, ...clash.fields.filter((f) => answer[f.key] === "theirs").map((f) => f.key)])].filter((k) => answer[k] !== "mine");
        clientId = crypto.randomUUID();
      }
      const out = await sure(() => post({ ...x, was, take, clientId }));
      if (out.status !== 409 || out.body.data?.kind !== "fields") return out;
      clash = out.body.data as Clash;
    }
  }, [ask]);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    let sent = 0;
    try {
      const mine = (await queue.all()).filter((x) => x.userId === me && x.state === "waiting");
      if (!mine.length) await fetch("/icon.svg", { method: "HEAD", cache: "no-store" });
      for (const w of mine) {
        const r = await sure(() => (w.kind === "file" ? sendFile(w.file!, w.fileName!, w.payload, w.id, w.madeAt) : post({ action: w.action, payload: w.payload, clientId: w.id, madeAt: w.madeAt, was: w.was, take: w.take })));
        const data = r.body.data as Waiting["conflict"];
        if (r.status < 300) { await queue.drop(w.id); sent++; }
        // Not paid for yet: the changes stay here, and go out once it is.
        else if (r.status === 401 || r.status === 402 || r.status >= 500) break;
        else await queue.put({ ...w, state: data?.kind === "count" || data?.kind === "fields" ? "conflict" : "refused", error: r.body.error, conflict: data });
      }
      setOnline(true); setSince(null);
    } catch { lost(); }
    flushing.current = false;
    await reload();
    if (sent) { toast(sent === 1 ? "1 change was sent" : `${sent} changes were sent`); void refresh(); }
  }, [lost, me, refresh, reload, toast]);

  const m = q.get("m"), pop = m && doing(m) ? [m, q.get("id") ?? "", q.get("to") ?? ""].join(":") : "";
  const { here, on } = useStream(path, pop, {
    change: (c) => heard(c.rev),
    // What was missed while the line was down is read in one go.
    back: (rev) => { heard(rev); if (!online || waiting.some((w) => w.state === "waiting")) void flush(); },
    drop: () => void flush(),
    bye: () => window.location.assign("/sign-in"),
  });
  useEffect(() => {
    failed.current = (e) => {
      if (e.status === 401) window.location.assign("/sign-in");
      else if (e.status === 403) router.replace(`/no-access?area=${encodeURIComponent(e.area ?? "")}`);
      else if (e.status === undefined) lost();
    };
  });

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
  }, [flush, lost, me, reload, save]);
  const locked = refs.billing.state === "locked";
  useEffect(() => { if (!locked) void flush(); }, [locked, flush]);
  // While offline, look for the connection again every 30 seconds.
  useEffect(() => { if (online) return; const t = setInterval(() => navigator.onLine && void flush(), 30000); return () => clearInterval(t); }, [online, flush]);
  // Without the live line, for instance behind a proxy that does not let it through, the page looks for changes itself.
  useEffect(() => { if (on || !online) return; const t = setInterval(() => document.visibilityState === "visible" && void refresh(), 15000); return () => clearInterval(t); }, [on, online, refresh]);
  // Some figures move with the clock and not with a change: the date, the vessel's place, what AGO is expected to be.
  useEffect(() => {
    let last = Date.now();
    const t = setInterval(() => {
      if (document.visibilityState === "hidden") return;
      if (local(new Date()).date !== refs.today || Date.now() - last > 600000) { last = Date.now(); void refresh(); }
      if (online && Date.now() - copied.current > 300000) void save();
    }, 30000);
    return () => clearInterval(t);
  }, [refs.today, refresh, online, save]);

  const others = useMemo(() => here.filter((x) => x.user !== me), [here, me]);
  const together = useMemo(() => (pop ? here.filter((x) => x.pop === pop && x.tab !== TAB) : []), [here, pop]);
  const live = useMemo<Live>(() => ({
    refs, clock, online, since, savedAt, waiting, flush, save, toast, refresh, others, together, rev: () => latest.current,
    act: (action, payload, opts = {}) => busy(async () => {
      const id = crypto.randomUUID(), madeAt = new Date().toISOString();
      try {
        const out = await settleAndSend({ action, payload, madeAt, was: opts.was }, id);
        if (!out) return { ok: false, error: "Nothing was saved yet. Look at what changed, then save again.", status: 409 };
        const { status, body } = out;
        if (status < 300) {
          latest.current = Math.max(latest.current, body.rev ?? 0);
          if (!opts.quiet) {
            if (body.mail === "kept") toast("Saved, but no email went out. No mailbox is connected yet.", "wait");
            else toast(typeof opts.done === "function" ? opts.done(body.result as never) : opts.done ?? "Saved");
          }
          return { ok: true, result: body.result as never, mail: body.mail, fresh: Promise.race([refresh(), pause(3000)]).then(() => {}) };
        }
        if (status === 401) window.location.assign("/sign-in");
        // Someone else got there first, so the page is behind.
        if (status === 409 || status === 404 || status === 402) void refresh();
        return { ok: false, error: body.error ?? "Something went wrong", status, data: body.data };
      } catch {
        lost();
        if (!OFFLINE_OK.has(action) || !opts.describe) return { ok: false, error: NO_LINK, status: 0 };
        await queue.put({ id, userId: me, kind: "do", action, payload, madeAt, was: opts.was, sub: "", ...opts.describe, by: myName, bytes: JSON.stringify(payload).length, state: "waiting" });
        await reload();
        toast("Saved on this device. It is sent when you are back online.", "wait");
        return { ok: true, result: null as never, queued: true, fresh: Promise.resolve() };
      }
    }),
    upload: (file, meta, describe, progress) => busy(async () => {
      const id = crypto.randomUUID(), madeAt = new Date().toISOString();
      try {
        const r = await sure(() => sendFile(file, file.name, meta, id, madeAt, progress));
        if (r.status < 300) latest.current = Math.max(latest.current, r.body.rev ?? 0);
        return r.status < 300 ? { ok: true, id: (r.body.result as { id: number } | undefined)?.id } : { ok: false, error: r.body.error };
      } catch {
        lost();
        await queue.put({ id, userId: me, kind: "file", action: "file.add", payload: meta, madeAt, sub: "", ...describe, by: myName, bytes: file.size, file, fileName: file.name, state: "waiting" });
        await reload();
        return { ok: true, queued: true };
      }
    }),
    async settle(id) { await queue.drop(id); await reload(); },
    async resolve(id) {
      const w = (await queue.all()).find((x) => x.id === id);
      if (w?.conflict?.kind !== "fields") return;
      try {
        const out = await settleAndSend({ action: w.action, payload: w.payload, madeAt: w.madeAt, was: w.was, take: w.take }, id, w.conflict);
        if (!out) return;
        if (out.status < 300) { await queue.drop(id); toast("Saved"); void refresh(); } else await queue.put({ ...w, state: "refused", error: out.body.error });
      } catch { lost(); }
      await reload();
    },
  }), [refs, clock, online, since, savedAt, waiting, flush, save, toast, refresh, others, together, busy, settleAndSend, lost, me, myName, reload]);

  const clash = clashes[0];
  return <Ctx.Provider value={live}>
    {children}
    {clash && <ClashBox key={clash.clash.title + clash.clash.at} clash={clash.clash} today={refs.today} onDone={(a) => { setClashes((x) => x.slice(1)); clash.done(a); }} />}
    <div aria-live="polite">{note && <div key={note.n} className={`toast ${note.tone}`} role="status"><span className="toast-mark"><Icon name={note.tone === "good" ? "check" : note.tone === "wait" ? "offline" : "alert"} size={13} /></span>{note.text}<button onClick={() => setNote(null)}>Close</button></div>}</div>
  </Ctx.Provider>;
}
/** What someone is doing right now, for the list of people online. */
export const doingNow = (x: Someone) => doing(x.pop) ?? pageOf(x.path);
