"use client";
import { APP_NAME } from "@/lib/app";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { Icon } from "@/components/icons";
import { Pop } from "@/components/pops/base";
import { useStream } from "@/components/stream";
import { unpack } from "@/lib/pack";
import type { Seen, ViewName, ViewOf } from "../views";

type Out = { ok: true; result: unknown } | { ok: false; error: string };
type Handed = { name: string; email: string; kind: "reset" | "invite" | "owner"; link: string };
type Live = {
  shell: ViewOf<"shell">;
  /** Makes a change and shows how it went. A link nobody can be emailed is shown to pass on by hand. */
  act(action: string, payload: unknown, done?: string): Promise<Out>;
  toast(text: string, tone?: "good" | "wait" | "bad"): void;
};
const Ctx = createContext<Live | null>(null);
export const useOwner = () => useContext(Ctx)!;

class NotRead extends Error { constructor(public status: number) { super(`The page was not read, ${status}`); } }
async function read<K extends ViewName>(name: K, q: Record<string, string>, signal?: AbortSignal): Promise<Seen<K>> {
  const r = await fetch(`/owner/api/view/${name}?${new URLSearchParams(q)}`, { signal, cache: "no-store" });
  if (r.status === 401) window.location.assign("/owner/sign-in");
  if (!r.ok) throw new NotRead(r.status);
  return unpack(await r.text()) as Seen<K>;
}
/** One page's figures. Starts with what the server sent along, and is read again whenever something changes in any company. */
export function useOwnerView<K extends ViewName>(name: K, q: Record<string, string>, first: Seen<K>) {
  const text = JSON.stringify(q), key = useMemo(() => ["owner", name, text], [name, text]);
  const { data, error } = useQuery<Seen<K>, NotRead>({ queryKey: key, queryFn: ({ signal }) => read(name, q, signal), initialData: first, initialDataUpdatedAt: first.at });
  return { data: (data.at >= first.at ? data : first).data, gone: error?.status === 404 };
}

export function OwnerProvider({ first, children }: { first: Seen<"shell">; children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 5000, gcTime: 600000, refetchOnWindowFocus: true, retry: (n, e) => ((e as NotRead).status ?? 500) >= 500 && n < 2 } } }));
  return <QueryClientProvider client={client}><Provider first={first}>{children}</Provider></QueryClientProvider>;
}
const GATHER = 2000;
function Provider({ first, children }: { first: Seen<"shell">; children: ReactNode }) {
  const client = useQueryClient(), path = usePathname(), { data: shell } = useOwnerView("shell", {}, first);
  const [note, setNote] = useState<{ text: string; tone: string; n: number } | null>(null), [handed, setHanded] = useState<Handed | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), soon = useRef<ReturnType<typeof setTimeout>>(undefined), last = useRef(0);
  const toast = useCallback<Live["toast"]>((text, tone = "good") => { clearTimeout(timer.current); setNote((x) => ({ text, tone, n: (x?.n ?? 0) + 1 })); timer.current = setTimeout(() => setNote(null), 5000); }, []);
  const refresh = useCallback(async () => { clearTimeout(soon.current); soon.current = undefined; last.current = Date.now(); await client.invalidateQueries({ queryKey: ["owner"] }); }, [client]);
  /** Busy companies change every second. The first change shows at once, the ones right after it together. */
  const heard = useCallback(() => { soon.current ??= setTimeout(() => void refresh(), Math.max(100, last.current + GATHER - Date.now())); }, [refresh]);
  const { on } = useStream(path, "", { change: heard, back: heard, drop() {}, bye: () => window.location.assign("/owner/sign-in") }, "/owner/api/live");
  // Without the live line the pages look for changes themselves. With it they still move with the clock.
  useEffect(() => { const t = setInterval(() => document.visibilityState === "visible" && void refresh(), on ? 60000 : 10000); return () => clearInterval(t); }, [on, refresh]);

  const live = useMemo<Live>(() => ({
    shell, toast,
    async act(action, payload, done = "Saved") {
      try {
        const r = await fetch("/owner/api/do", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, payload }) }), body = await r.json().catch(() => ({})) as { result?: unknown; error?: string };
        if (r.status === 401) window.location.assign("/owner/sign-in");
        void refresh();
        if (!r.ok) return { ok: false, error: body.error ?? "Something went wrong on our side" };
        const x = body.result as Handed | null;
        if (x && typeof x === "object" && x.link) setHanded(x); else toast(done);
        return { ok: true, result: body.result };
      } catch { return { ok: false, error: "This needs a connection. Nothing was changed." }; }
    },
  }), [shell, toast, refresh]);
  return <Ctx.Provider value={live}>
    {children}
    {handed && <HandOver x={handed} onClose={() => setHanded(null)} />}
    <div aria-live="polite">{note && <div key={note.n} className={`toast ${note.tone}`} role="status"><span className="toast-mark"><Icon name={note.tone === "good" ? "check" : "alert"} size={13} /></span>{note.text}<button onClick={() => setNote(null)}>Close</button></div>}</div>
  </Ctx.Provider>;
}

function HandOver({ x, onClose }: { x: Handed; onClose(): void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Pop title={`Send this link to ${x.name}`} sub={x.email} onClose={onClose} foot={<><button className="btn" onClick={onClose}>Close</button><button className="btn primary" onClick={() => void navigator.clipboard.writeText(x.link).then(() => setCopied(true), () => {})}><Icon name={copied ? "check" : "copy"} size={14} />{copied ? "Copied" : "Copy link"}</button></>}>
      <div className="body">
        <p>{x.kind === "reset" ? "It lets them choose a new password, once, within an hour." : x.kind === "invite" ? "It lets them choose a password and join, once, within seven days." : `It makes them an owner of ${APP_NAME}, once, within two days.`}</p>
        <input className="input" readOnly value={x.link} aria-label="Link" onFocus={(e) => e.target.select()} />
        <p className="note yellow">No mailbox is connected, so nothing was emailed. Anyone with this link can use it, so send it to {x.name} only. It is shown here once.</p>
      </div>
    </Pop>
  );
}
