"use client";
import { useEffect, useRef, useState } from "react";
import type { Changed, Someone } from "@/lib/hub";

/** This tab, for as long as it is open. */
export const TAB = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2).padEnd(12, "0");
type Hear = { change(c: Changed): void; drop(): void; back(rev: number): void; bye(): void };
const HIDDEN = 120000;

/**
 * The line to the server that says what changed and who else is here. It opens again by itself when it breaks, closes
 * when nobody has looked at the tab for two minutes, and one window needs only one: the tab in front.
 */
export function useStream(path: string, pop: string, hear: Hear, url = "/api/live") {
  const [here, setHere] = useState<Someone[]>([]), [on, setOn] = useState(false);
  const to = useRef(hear), at = useRef({ path, pop }), told = useRef("");
  useEffect(() => { to.current = hear; });

  useEffect(() => {
    let es: EventSource | null = null, again: ReturnType<typeof setTimeout> | undefined, hide: ReturnType<typeof setTimeout> | undefined, tries = 0;
    const tabs = "BroadcastChannel" in window ? new BroadcastChannel(`loadline ${url}`) : null;
    const shut = () => { clearTimeout(again); es?.close(); es = null; setOn(false); };
    const open = () => {
      if (es || document.visibilityState === "hidden") return;
      clearTimeout(again);
      const { path, pop } = at.current, line = new EventSource(`${url}?${new URLSearchParams({ tab: TAB, path, pop })}`);
      es = line;
      told.current = `${path}|${pop}`;
      const read = <T,>(run: (x: T) => void) => (e: Event) => run(JSON.parse((e as MessageEvent<string>).data) as T);
      line.addEventListener("hello", read<{ rev: number; here: Someone[] }>((x) => { tries = 0; setOn(true); setHere(x.here); to.current.back(x.rev); tabs?.postMessage("front"); tell(); }));
      line.addEventListener("change", read<Changed>((x) => to.current.change(x)));
      line.addEventListener("here", read<Someone[]>(setHere));
      line.addEventListener("bye", () => { shut(); to.current.bye(); });
      line.onerror = () => { if (es !== line) return; shut(); if (tries) setHere([]); to.current.drop(); again = setTimeout(open, Math.min(30000, 1000 * 2 ** tries++)); };
    };
    const look = () => {
      clearTimeout(hide);
      if (document.visibilityState === "hidden") hide = setTimeout(shut, HIDDEN); else { tries = 0; open(); }
    };
    if (tabs) tabs.onmessage = () => { if (document.visibilityState === "hidden") shut(); };
    const wake = () => { tries = 0; open(); };
    open();
    document.addEventListener("visibilitychange", look); window.addEventListener("online", wake); window.addEventListener("pagehide", shut); window.addEventListener("pageshow", look);
    return () => { clearTimeout(hide); shut(); tabs?.close(); document.removeEventListener("visibilitychange", look); window.removeEventListener("online", wake); window.removeEventListener("pagehide", shut); window.removeEventListener("pageshow", look); };
  }, [url]);

  /** Says where this tab is now, if the server has not heard yet. */
  const tell = () => {
    const now = `${at.current.path}|${at.current.pop}`;
    if (told.current === now) return;
    told.current = now;
    void fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tab: TAB, ...at.current }) }).catch(() => { told.current = ""; });
  };
  useEffect(() => {
    at.current = { path, pop };
    if (!on) return;
    const t = setTimeout(tell, 250);
    return () => clearTimeout(t);
  }, [path, pop, on]);
  return { here, on };
}
