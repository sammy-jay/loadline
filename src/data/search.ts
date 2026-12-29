import type { Session } from "@/lib/auth";
import type { Entry } from "@/lib/search";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { addDays, dayOrToday, wdm } from "@/lib/dates";
import { dueState, rentalState, stockState } from "@/lib/calc";
import { num, plural } from "@/lib/format";
import { getAgo, getBackloads, getContractors, getDeliveries, getFiles, getRentals, getStock } from "./tables";

export const STATUS = { packing: ["Packing", "grey"], checked: ["Checked", "blue"], loaded: ["Loaded", "blue"], sailing: ["Sailing", "blue"], received: ["Received", "green"] } as const;

/** Every record this person may see, in one flat list. */
export async function searchIndex(s: Session, opts: { siteId?: number; days?: number } = {}): Promise<Entry[]> {
  const id = s.company.id, on = today();
  const from = opts.days ? addDays(on, -opts.days) : "0000";
  const see = (x: Parameters<typeof can>[1]) => can(s.user.role, x, "View");
  const [stock, deliveries, backloads, rentals, contractors, files, ago] = await Promise.all([getStock(id), getDeliveries(id), getBackloads(id), getRentals(id), getContractors(id), getFiles(id), getAgo(id, s.company.agoMinimum)]);
  const site = (x: number | null) => s.sites.find((y) => y.id === x)?.name ?? "";
  const here = (x: number | null) => !opts.siteId || !x || x === opts.siteId;
  const out: Entry[] = [];
  const add = (group: string, icon: Entry["icon"], title: string, sub: (string | null | false | undefined)[], href: string, keys: { name?: string; serial?: string | null; waybill?: string | null }, pill?: string, tone?: Entry["tone"]) =>
    out.push({ group, icon, title, sub: sub.filter(Boolean).join(", "), href, pill, tone, name: [title, keys.name].filter(Boolean).join(" "), serial: keys.serial ?? "", waybill: keys.waybill ?? "" });

  if (see("Inventory")) {
    for (const x of stock) if (here(x.siteId)) { const st = stockState(x); add("Inventory", "box", x.name, [x.serial, site(x.siteId), `${num(x.onHand)} on hand`], `/inventory?id=${x.id}`, { name: x.code, serial: x.serial }, st.label, st.tone); }
    for (const d of deliveries) if (d.status !== "received" && here(d.siteId)) add("Inventory", "box", `${d.longLabel} ${d.status === "arrived" ? "arrived" : "expected"}`, [d.waybill, dayOrToday(d.dueOn, on)], d.stockId ? `/inventory?id=${d.stockId}` : "/calendar", { waybill: d.waybill, name: d.supplier ?? "" }, d.status === "arrived" ? "Arrived" : "Expected", "grey");
  }
  if (see("Backload")) for (const b of backloads) if (b.sailOn >= from) {
    const [label, tone] = STATUS[b.status];
    add("Backload", "ship", `${b.number}, ${b.vessel}`, [b.waybill, plural(b.lines.length, "unit"), dayOrToday(b.sailOn, on)], `/backload/${b.id}`, { waybill: b.waybill }, label, tone);
    for (const l of b.lines) add("Backload", "ship", l.contents, [l.unitNo, b.number], `/backload/${b.id}`, { serial: l.unitNo, waybill: b.waybill, name: l.owner }, l.missing ? "Missing" : label, l.missing ? "red" : tone);
  }
  if (see("Rentals")) for (const r of rentals) if (here(r.siteId) && (!r.returnedOn || r.returnedOn >= from)) { const st = rentalState(r, on, s.company.warnDays); add("Rentals", "timer", r.name, [r.serial, r.code, r.contractor], `/rentals?id=${r.id}`, { name: `${r.code} ${r.contractor}`, serial: r.serial, waybill: r.waybill }, st.label, st.tone); }
  const money = see("Service charges");
  for (const c of contractors) {
    const d = c.next && money ? dueState(c.next.balance, c.next.dueOn, on) : null;
    add("Contractors", "building", c.name, [c.service, c.contractNo], `/contractors/${c.id}`, { name: `${c.service} ${c.contactName ?? ""}`, serial: c.contractNo }, d?.key === "late" ? `${plural(d.days, "day")} late` : undefined, "red");
    if (money) for (const i of c.invoices) if (i.number && (i.balance > 0 || i.dueOn >= from)) add("Contractors", "receipt", `Invoice ${i.number}`, [c.name, i.period], `/contractors/${c.id}`, { serial: i.number, name: c.name }, i.balance > 0 ? `Due ${wdm(i.dueOn)}` : "Settled", i.balance > 0 ? "grey" : "green");
  }
  if (see("AGO tracker")) for (const a of ago) if (here(a.site.id)) for (const d of a.deliveries) if (d.on >= from) add("AGO tracker", "fuel", `AGO ${num(d.litres)} L`, [d.waybill, dayOrToday(d.on, on), d.supplier], "/ago", { waybill: d.waybill, name: d.supplier }, d.status === "short" ? "Short" : undefined, "yellow");
  for (const f of files) if (!f.missing && canSeeFile(s.user.role, f) && (f.addedOn ?? "9999") >= from) add("Files", f.type === "Photo" ? "photo" : f.type === "Invoice" ? "receipt" : "file", f.name, [f.type, f.belongsLabel, f.belongsSub], `/files/${f.id}`, { name: `${f.belongsLabel} ${f.belongsSub} ${f.details.supplier ?? ""}`, waybill: f.details.waybill });
  return out;
}
export const canSeeFile = (role: Session["user"]["role"], f: { type: string; visibility: string }) => (f.visibility === "money" ? can(role, "Service charges", "Full") : f.type !== "Invoice" || can(role, "Service charges", "View"));
