"use client";
import { useEffect, useState } from "react";
import { same } from "@/lib/same";

/**
 * A form over records that can change while someone is typing. Fields they typed in keep what they typed, the others
 * follow the records. `seen` is what each field held when they started on it, which is how the server can tell whether
 * someone else changed the same field meanwhile.
 */
export function useDraft<T extends object>(now: T) {
  const [typed, setTyped] = useState<{ [K in keyof T]?: { v: T[K]; was: T[K] } }>({});
  const f = { ...now }, seen = { ...now };
  for (const k of Object.keys(typed) as (keyof T)[]) { f[k] = typed[k]!.v; seen[k] = typed[k]!.was; }
  const set = (to: Partial<T>) => setTyped((x) => { const n = { ...x }; for (const k of Object.keys(to) as (keyof T)[]) n[k] = { v: to[k] as T[typeof k], was: x[k] ? x[k]!.was : now[k] }; return n; });
  return {
    f, seen, set, dirty: (Object.keys(typed) as (keyof T)[]).some((k) => !same(f[k], seen[k])),
    on: (k: keyof T) => (e: { target: { value: string } }) => set({ [k]: e.target.value } as Partial<T>),
    /** Lets go of what was saved. Something typed since then stays. */
    drop: (sent: Partial<T>) => setTyped((x) => Object.fromEntries(Object.entries(x).filter(([k, t]) => !same((t as { v: unknown }).v, sent[k as keyof T]))) as typeof x),
  };
}
/** Asks before the tab closes while something is not saved yet. */
export function useUnsaved(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [on]);
}
