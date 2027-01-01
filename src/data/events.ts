import type { Session } from "@/lib/auth";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { local } from "@/lib/dates";
import { does, firstWord, litres, money, moneyShort, num, plural, tonnes } from "@/lib/format";
import { getDb } from "@/db";
import { getAgo, getBackloads, getContractors, getDeliveries, getFiles, getRentals, paperName } from "./tables";
import { getEquipment } from "./finder";
import { canSeeFile } from "./search";

export type Kind = "stock" | "boat" | "hire" | "late" | "pay" | "ago";
/** One thing on one day. Short text for the month, a title and a line under it for the day list and the week. */
export type Event = { key: string; on: string; time?: string; kind: Kind; short: string; title: string; sub: string; href?: string; pop?: [m: string, id: number, to?: string]; act?: string; pill?: string; order: number; lane: "boat" | "hire" | "stock" | "pay" | null; until?: string; quiet?: boolean };
const RANK: Record<Kind, number> = { boat: 0, pay: 1, hire: 2, stock: 3, late: 4, ago: 5 };

export async function loadEvents(s: Session): Promise<Event[]> {
  const id = s.company.id, on = today(), role = s.user.role;
  const see = (x: Parameters<typeof can>[1]) => can(role, x, "View");
  const db = await getDb();
  const [deliveries, backloads, rentals, contractors, ago] = await Promise.all([getDeliveries(id), getBackloads(id), getRentals(id, s.side), getContractors(id, s.side), getAgo(id, s.company.agoMinimum)]);
  const numbers = backloads.map((b) => b.number);
  const moves = numbers.length ? await db.movements.find({ companyId: id, reference: { $in: numbers } }, { sort: { id: 1 } }) : [];
  const out: Omit<Event, "order">[] = [];

  const ours = s.side === "in";
  if (ours && see("Inventory")) for (const d of deliveries) {
    const waiting = d.status !== "received", edit = can(role, "Inventory", "Edit");
    out.push({
      key: `d${d.id}`, on: d.dueOn, kind: "stock", lane: "stock", short: d.label, title: d.longLabel, sub: [d.supplier && firstWord(d.supplier), d.waybill].filter(Boolean).join(", "), href: d.stockId ? `/inventory?id=${d.stockId}` : undefined,
      ...(d.status === "received" ? { pill: "In" } : waiting && edit && d.dueOn <= on ? { pop: ["add-stock", d.stockId ?? 0, String(d.id)] as [string, number, string], act: d.status === "arrived" ? "Check in" : "Add" } : {}),
    });
  }
  if (ours && see("Backload")) for (const b of backloads) {
    const base = { kind: "boat" as const, href: `/backload/${b.id}` }, size = `${plural(b.lines.length, "unit")}, ${tonnes(b.kg)}`;
    out.push({ ...base, key: `b${b.id}`, on: b.sailOn, lane: "boat", short: `${b.number}, ${plural(b.lines.length, "unit")}`, title: b.departedAt ? `${b.vessel} sailed` : `${b.number} sails`, sub: b.departedAt ? size : `${b.vessel}, ${size}`, time: b.departedAt ? local(b.departedAt).time : undefined });
    if (b.signedAt) {
      const out3 = moves.filter((m) => m.reference === b.number && m.quantity < 0).sort((x, y) => x.quantity - y.quantity).map((m) => `${num(-m.quantity)} ${m.title.split(",")[0].split(" ").pop()!.toLowerCase()}`);
      out.push({ ...base, key: `s${b.id}`, on: local(b.signedAt).date, time: local(b.signedAt).time, lane: null, quiet: true, short: "", title: `${b.number} signed off`, sub: out3.length ? `${out3.join(", ")} out` : b.packedBy ? `Packed by ${b.packedBy}` : size });
    }
    if (b.status === "sailing" && b.dueAt) out.push({ ...base, key: `a${b.id}`, on: local(b.dueAt).date, time: local(b.dueAt).time, lane: null, quiet: true, short: "", title: `Due at ${b.to.port}`, sub: b.receiver ? `${b.receiver} to receive` : b.number, ...(can(role, "Backload", "Sign") ? { pop: ["receive", b.id], act: "Receive" } : {}) });
    if (b.receivedAt) out.push({ ...base, key: `r${b.id}`, on: local(b.receivedAt).date, time: local(b.receivedAt).time, lane: null, quiet: true, short: "", title: `${b.number} received at ${b.to.name}`, sub: b.receivedBy ? `By ${b.receivedBy}` : size });
  }
  if (see("Rentals")) for (const r of rentals) {
    const base = { lane: null, sub: `${r.contractorShort}, ${r.code}`, href: `/rentals?${r.returnedOn ? "tab=returned&" : ""}id=${r.id}` };
    out.push({ ...base, key: `h${r.id}`, on: r.startOn, kind: "hire", short: does(r.shortName, "start"), title: does(r.shortName, "start") });
    if (r.returnedOn) out.push({ ...base, key: `x${r.id}`, on: r.returnedOn, kind: "hire", short: `${r.shortName} returned`, title: `${r.shortName} returned` });
    else if (r.endOn < on) out.push({ ...base, key: `o${r.id}`, on: r.endOn, kind: "late", short: `${r.shortName} off-hire`, title: `${r.shortName} should have ended`, ...(can(role, "Rentals", "Edit") ? { pop: [ours ? "off-hire" : "share-or-message", r.id], act: "Ask" } : {}) });
    else out.push({ ...base, key: `e${r.id}`, on: r.endOn, kind: "hire", short: does(r.shortName, "end"), title: does(r.shortName, "end") });
  }
  if (see("Service charges")) for (const c of contractors) for (const i of c.invoices) {
    const what = [i.number, i.period].filter(Boolean).join(", ");
    if (i.balance > 0) out.push({ key: `i${i.id}`, on: i.dueOn, kind: i.dueOn < on ? "late" : "pay", lane: "pay", short: `${c.shortName} ${moneyShort(i.balance, c.currency)}`, title: c.name, sub: money(i.balance, c.currency), href: `/bills/${i.id}`, ...(can(role, "Service charges", "Edit") ? { pop: ["payment", i.id], act: ours ? "Pay" : "Paid" } : {}) });
    else if (i.paidOn) out.push({ key: `p${i.id}`, on: i.paidOn, kind: "pay", lane: "pay", short: `${c.shortName} paid`, title: `${c.name} paid`, sub: `${what}, ${money(i.amount, c.currency)}`, href: `/bills/${i.id}` });
  }
  if (ours && see("AGO tracker")) for (const a of ago) {
    for (const d of a.deliveries) out.push({ key: `g${d.id}`, on: d.on, kind: "ago", lane: null, short: `AGO ${litres(d.litres)}`, title: `AGO ${litres(d.litres)}`, sub: [firstWord(d.supplier), d.waybill].filter(Boolean).join(", "), href: "/ago", pill: d.status === "short" ? "Short" : undefined });
    if (a.minimumOn) out.push({ key: `m${a.site.id}`, on: a.minimumOn, kind: "late", lane: null, short: "AGO at minimum", title: "AGO reaches its minimum", sub: `${a.site.name}, ${litres(s.company.agoMinimum)}`, href: "/ago" });
  }
  // Papers that run out, and inspections of its own equipment.
  const kept = await getFiles(id);
  for (const f of kept) if (f.expiresOn && !f.missing && canSeeFile(role, f)) out.push({ key: `f${f.id}`, on: f.expiresOn, kind: f.expiresOn < on ? "late" : "stock", lane: null, short: `${paperName(f).slice(0, 24)} expires`, title: `${paperName(f)} ${f.expiresOn < on ? "expired" : "expires"}`, sub: f.belongsLabel, href: `/files/${f.id}` });
  if (!ours && see("Rentals")) for (const e of await getEquipment(id)) if (!e.retiredAt) for (const [what, day] of [["Certificate", e.certificateOn], ["Inspection", e.inspectDueOn], ["Service", e.serviceDueOn]] as const) if (day) out.push({ key: `q${e.id}${what}`, on: day, kind: day < on ? "late" : "stock", lane: null, short: `${e.name.split(",")[0]} ${what.toLowerCase()}`, title: `${what} of ${e.name} ${what === "Certificate" ? "expires" : "is due"}`, sub: e.code, href: `/equipment?id=${e.id}` });
  return out.map((e) => ({ ...e, order: RANK[e.kind] })).sort((a, b) => a.on.localeCompare(b.on) || a.order - b.order);
}
