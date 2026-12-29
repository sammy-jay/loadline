/** The columns a new company starts with in its daily AGO sheet. */
export const AGO_SERVICES = ["Rig generator", "Rentals", "Cranes", "Company trucks", "Cleaning", "Camp"];

/** One service on one day. No litres takes the entry off the sheet again. */
export type AgoLine = { serviceId?: number; name?: string; litres: number | null; note?: string };
export type AgoUse = { on: string; serviceId: number; litres: number; note: string | null };

/** Litres a day was recorded with before they were split over the services. New lines are taken out of them first. */
export const leftToSplit = (total: number, wasSplit: number, nowSplit: number) => Math.max(0, total - wasSplit - Math.max(0, nowSplit - wasSplit));

type Waits = { action: string; state: string; payload: unknown };
/** Adds the days still waiting on this computer, so the sheet already shows them. */
export function withWaitingUse<D extends { on: string; used: number }>(siteId: number, services: { id: number; name: string }[], uses: AgoUse[], days: D[], waiting: Waits[]) {
  const mine = waiting.filter((w) => w.action === "ago.log" && w.state === "waiting" && (w.payload as { siteId: number }).siteId === siteId);
  if (!mine.length) return { uses, used: new Map(days.map((d) => [d.on, d.used])), pending: new Set<string>() };
  const all = new Map(uses.map((u) => [`${u.on}:${u.serviceId}`, u])), used = new Map(days.map((d) => [d.on, d.used])), pending = new Set<string>();
  const split = (on: string) => [...all.values()].reduce((n, u) => n + (u.on === on ? u.litres : 0), 0);
  for (const w of mine) {
    const p = w.payload as { on: string; lines: AgoLine[]; rest?: number };
    const was = split(p.on), total = used.get(p.on) ?? 0;
    for (const l of p.lines) {
      const id = l.serviceId ?? services.find((s) => s.name.toLowerCase() === l.name?.trim().toLowerCase())?.id;
      if (!id) continue;
      const key = `${p.on}:${id}`;
      pending.add(key);
      if (l.litres === null) all.delete(key); else all.set(key, { on: p.on, serviceId: id, litres: l.litres, note: l.note ?? all.get(key)?.note ?? null });
    }
    used.set(p.on, split(p.on) + (p.rest ?? leftToSplit(total, was, split(p.on))));
  }
  return { uses: [...all.values()], used, pending };
}
