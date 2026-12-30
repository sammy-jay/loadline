/** Two values that mean the same to a person: blank is blank, and lists are compared item by item. */
export function same(a: unknown, b: unknown): boolean {
  const flat = (v: unknown) => (v === undefined || v === "" ? null : v);
  const [x, y] = [flat(a), flat(b)];
  if (x === y) return true;
  if (typeof x !== "object" || typeof y !== "object" || !x || !y) return false;
  return JSON.stringify(x) === JSON.stringify(y);
}
/** What two people changed at the same time. `key` names the field when the answer is sent back. */
export type Clash = { kind: "fields"; title: string; by: string; at: string | null; fields: { key: string; label: string; was: string; mine: string; theirs: string; now: unknown }[] };
