import type { Clash } from "./same";

/** The copy kept on this computer: changes waiting to be sent, and the records for searching. */
export type Waiting = {
  id: string; userId: number; kind: "do" | "file"; action: string; payload: unknown; madeAt: string;
  title: string; sub: string; where: string; by: string; bytes: number;
  file?: Blob; fileName?: string;
  /** What the fields held when the person started, so nobody else's change is overwritten later. */
  was?: Record<string, unknown>; take?: string[];
  state: "waiting" | "conflict" | "refused"; error?: string; conflict?: CountConflict | Clash;
};
export type CountConflict = { kind: "count"; stockId: number; name: string; site: string; unit: string; was: number; mine: number; theirs: { value: number; by: string; at: string | null; note: string } };

let opening: Promise<IDBDatabase> | undefined;
function open() {
  return (opening ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("loadline", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("queue", { keyPath: "id" }); r.result.createObjectStore("kept"); };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { opening = undefined; no(r.error); };
  }));
}
async function use<T>(store: "queue" | "kept", mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode);
    const r = run(tx.objectStore(store));
    tx.oncomplete = () => ok(r.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const queue = {
  all: async () => (await use<Waiting[]>("queue", "readonly", (s) => s.getAll())).sort((a, b) => a.madeAt.localeCompare(b.madeAt) || a.id.localeCompare(b.id)),
  put: (w: Waiting) => use("queue", "readwrite", (s) => s.put(w)),
  drop: (id: string) => use("queue", "readwrite", (s) => s.delete(id)),
};
export const kept = {
  get: <T,>(key: string) => use<T | undefined>("kept", "readonly", (s) => s.get(key)),
  put: (key: string, v: unknown) => use("kept", "readwrite", (s) => s.put(v, key)),
};
/** Removes the saved pages and records, but keeps changes that still have to be sent. */
export async function forgetCopy() {
  await use("kept", "readwrite", (s) => s.clear());
  if ("caches" in window) await caches.delete("pages");
}
/** Signing out removes the saved copy and this person's unsent changes. */
export async function forget(userId: number) {
  for (const w of await queue.all()) if (w.userId === userId) await queue.drop(w.id);
  await forgetCopy();
}
