import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";

const store = new AsyncLocalStorage<Map<unknown, Map<string, unknown>>>();
/** Runs something in which every reader below asks the database only once. */
export const once = <T>(run: () => Promise<T>) => store.run(new Map(), run);

/** Like React's cache, but it also works outside pages: in API routes and in the background. */
export function reader<A extends (string | number | undefined)[], R>(read: (...a: A) => Promise<R>): (...a: A) => Promise<R> {
  const onPage = cache(read);
  return (...a) => {
    const all = store.getStore();
    if (!all) return onPage(...a);
    let mine = all.get(read);
    if (!mine) all.set(read, (mine = new Map()));
    const key = JSON.stringify(a);
    if (!mine.has(key)) mine.set(key, read(...a));
    return mine.get(key) as Promise<R>;
  };
}
