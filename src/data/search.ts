import type { Session } from "@/lib/auth";
import type { Entry } from "@/lib/search";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { addDays, dayOrToday, wdm } from "@/lib/dates";
import { dueState, rentalState, stockState } from "@/lib/calc";
import { num, plural } from "@/lib/format";
import { words } from "@/lib/sides";
import { getBudgets, getEquipment, getRequests, getTickets } from "./finder";
import { getDb } from "@/db";
import { getAgo, getBackloads, getContractors, getDeliveries, getFiles, getRentals, getStock } from "./tables";

export const STATUS = { packing: ["Packing", "grey"], checked: ["Checked", "blue"], loaded: ["Loaded", "blue"], sailing: ["Sailing", "blue"], received: ["Received", "green"] } as const;

/** Every record this person may see, in one flat list. */
export async function searchIndex(s: Session, opts: { siteId?: number; days?: number } = {}): Promise<Entry[]> {
  const id = s.company.id, on = today();
  const from = opts.days ? addDays(on, -opts.days) : "0000";
  const see = (x: Parameters<typeof can>[1]) => can(s.user.role, x, "View");
  const [stock, deliveries, backloads, rentals, contractors, files, ago] = await Promise.all([getStock(id), getDeliveries(id), getBackloads(id), getRentals(id, s.side), getContractors(id, s.side), getFiles(id), getAgo(id, s.company.agoMinimum)]);
  const site = (x: number | null) => s.sites.find((y) => y.id === x)?.name ?? "";
  const here = (x: number | null) => !opts.siteId || !x || x === opts.siteId;
  const out: Entry[] = [];
  const add = (group: string, icon: Entry["icon"], title: string, sub: (string | null | false | undefined)[], href: string, keys: { name?: string; serial?: string | null; waybill?: string | null }, pill?: string, tone?: Entry["tone"]) =>
    out.push({ group, icon, title, sub: sub.filter(Boolean).join(", "), href, pill, tone, name: [title, keys.name].filter(Boolean).join(" "), serial: keys.serial ?? "", waybill: keys.waybill ?? "" });

  const ours = s.side === "in", say = words(s.side);
  if (ours && see("Inventory")) {
    for (const x of stock) if (here(x.siteId)) { const st = stockState(x); add("Inventory", "box", x.name, [x.serial, site(x.siteId), `${num(x.onHand)} on hand`], `/inventory?id=${x.id}`, { name: x.code, serial: x.serial }, st.label, st.tone); }
    for (const d of deliveries) if (d.status !== "received" && here(d.siteId)) add("Inventory", "box", `${d.longLabel} ${d.status === "arrived" ? "arrived" : "expected"}`, [d.waybill, dayOrToday(d.dueOn, on)], d.stockId ? `/inventory?id=${d.stockId}` : "/calendar", { waybill: d.waybill, name: d.supplier ?? "" }, d.status === "arrived" ? "Arrived" : "Expected", "grey");
  }
  if (ours && see("Backload")) for (const b of backloads) if (b.sailOn >= from) {
    const [label, tone] = STATUS[b.status];
    add("Backload", "ship", `${b.number}, ${b.vessel}`, [b.waybill, plural(b.lines.length, "unit"), dayOrToday(b.sailOn, on)], `/backload/${b.id}`, { waybill: b.waybill }, label, tone);
    for (const l of b.lines) add("Backload", "ship", l.contents, [l.unitNo, b.number], `/backload/${b.id}`, { serial: l.unitNo, waybill: b.waybill, name: l.owner }, l.missing ? "Missing" : label, l.missing ? "red" : tone);
  }
  if (see("Rentals")) for (const r of rentals) if (here(r.siteId) && (!r.returnedOn || r.returnedOn >= from)) { const st = rentalState(r, on, s.company.warnDays); add("Hires", "timer", r.name, [r.serial, r.code, r.contractor], `/rentals?id=${r.id}`, { name: `${r.code} ${r.contractor}`, serial: r.serial, waybill: r.waybill }, st.label, st.tone); }
  const money = see("Service charges");
  for (const c of contractors) {
    const d = c.next && money ? dueState(c.next.balance, c.next.dueOn, on) : null;
    add(say.parties, "building", c.name, [c.service, c.contractNo], `/contractors/${c.id}`, { name: `${c.service} ${c.contactName ?? ""}`, serial: c.contractNo }, d?.key === "late" ? `${plural(d.days, "day")} late` : undefined, "red");
    if (money) for (const i of c.invoices) if (i.number && (i.balance > 0 || i.dueOn >= from)) add(say.bills, "receipt", `${say.bill} ${i.number}`, [c.name, i.period], `/bills/${i.id}`, { serial: i.number, name: c.name }, i.balance > 0 ? `Due ${wdm(i.dueOn)}` : "Settled", i.balance > 0 ? "grey" : "green");
  }
  if (!ours) {
    const who = (x: number) => contractors.find((c) => c.id === x)?.name ?? "";
    if (see("Rentals")) for (const e of await getEquipment(id)) { const out = rentals.find((r) => r.equipmentId === e.id && !r.returnedOn && r.startOn <= on); add("Equipment", "box", e.name, [e.serial, e.code, e.category], `/equipment?id=${e.id}`, { name: e.code, serial: e.serial }, e.retiredAt ? "Retired" : out ? "On hire" : "Free", e.retiredAt ? "grey" : out ? "blue" : "green"); }
    if (see("Job tickets")) for (const t of await getTickets(id)) if (!t.replacedBy && t.on >= from) add("Job tickets", "file", `Job ticket ${t.number}`, [who(t.contractorId), t.site, t.work.slice(0, 60)], `/tickets?id=${t.id}`, { name: `${t.work} ${who(t.contractorId)}`, serial: t.number }, t.status === "signed" ? "Signed" : "Not signed", t.status === "signed" ? "green" : "yellow");
    if (money) for (const q of await (await getDb()).quotes.find({ companyId: id }, { sort: { id: -1 }, limit: 500 })) add("Quotes", "file", `Quote ${q.number}`, [who(q.contractorId), q.title], `/quotes?id=${q.id}`, { name: `${q.title} ${who(q.contractorId)}`, serial: q.number });
  } else {
    if (see("Requests")) for (const q of await getRequests(id)) if (here(q.siteId)) add("Requests", "plus", q.title, [q.number, site(q.siteId), q.by], `/requests?id=${q.id}`, { name: q.by, serial: q.number }, q.status === "open" ? "To approve" : undefined, "yellow");
    if (money) for (const b of await getBudgets(id)) add("Budgets", "chart", b.name, [b.what === "well" ? "Well" : "Project"], `/budgets?id=${b.id}`, {});
  }
  if (ours && see("AGO tracker")) for (const a of ago) if (here(a.site.id)) for (const d of a.deliveries) if (d.on >= from) add("AGO tracker", "fuel", `AGO ${num(d.litres)} L`, [d.waybill, dayOrToday(d.on, on), d.supplier], "/ago", { waybill: d.waybill, name: d.supplier }, d.status === "short" ? "Short" : undefined, "yellow");
  for (const f of files) if (!f.missing && canSeeFile(s.user.role, f) && (f.addedOn ?? "9999") >= from) add("Files", f.type === "Photo" ? "photo" : f.type === "Invoice" ? "receipt" : "file", f.name, [f.type, f.belongsLabel, f.belongsSub], `/files/${f.id}`, { name: `${f.belongsLabel} ${f.belongsSub} ${f.details.supplier ?? ""}`, waybill: f.details.waybill });
  return out;
}
export const canSeeFile = (role: Session["user"]["role"], f: { type: string; visibility: string }) => (f.visibility === "money" ? can(role, "Service charges", "Full") : f.type !== "Invoice" || can(role, "Service charges", "View"));
