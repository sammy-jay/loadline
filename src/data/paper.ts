import type { Session } from "@/lib/auth";
import type { FileRow } from "./tables";
import { getBackloads, getContractors, getRentals } from "./tables";
import { dMonthYear } from "@/lib/dates";
import { money, num, tonnes } from "@/lib/format";

/** A sheet drawn from the records, for sample files that were never uploaded. */
export type Paper = { from: string; place: string; kind: string; number: string; fields: [string, string][]; head: [string, string, string]; rows: { a: string; b: string; c: string; flag?: boolean }[]; signed: { by: string; note: string } | null };

export async function paperOf(s: Session, f: FileRow): Promise<Paper | null> {
  if (f.storageKey || f.missing || f.type === "Photo") return null;
  const d = f.details, id = s.company.id;
  if (d.items) return {
    from: d.supplier ?? f.belongsSub, place: d.base ?? "", kind: f.type, number: d.waybill ?? "",
    fields: [["Date", dMonthYear(d.date ?? f.addedOn!)], ["Items", String(d.items.length)], ["From", d.from ?? ""], ["To", d.to ?? ""]],
    head: ["Item", "Unit", "Sent"], rows: d.items.map((i) => ({ a: i.item, b: i.unit, c: num(i.sent), flag: i.flag })), signed: f.addedBy ? { by: f.addedBy, note: d.receivedNote ?? `Received by ${f.addedBy}` } : null,
  };
  if (f.entity === "backload") {
    const b = (await getBackloads(id)).find((x) => x.id === f.entityId);
    if (b) return {
      from: s.company.name, place: b.from.name, kind: "Backload manifest", number: b.number, fields: [["Vessel", b.vessel], ["Waybill", b.waybill ?? ""], ["From", b.from.name], ["To", b.to.port]],
      head: ["Contents", "Unit", "Weight"], rows: b.lines.map((l) => ({ a: l.contents, b: l.unitNo, c: tonnes(l.kg) })), signed: b.packedBy ? { by: b.packedBy, note: `Signed by ${b.packedBy}, ${b.lines.length} units, ${tonnes(b.kg)}` } : null,
    };
  }
  if (f.entity === "invoice") {
    const c = (await getContractors(id)).find((x) => x.id === f.contractorId), i = c?.invoices.find((x) => x.id === f.entityId);
    if (c && i) return {
      from: c.name, place: c.service, kind: "Invoice", number: i.number ?? "", fields: [["Billed to", s.company.name], ["Contract", c.contractNo], ["For", `${i.period} charges`], ["Due", dMonthYear(i.dueOn)]],
      head: ["Description", "", "Amount"], rows: [{ a: `${c.service}, ${i.period}`, b: "", c: money(i.amount, c.currency) }, { a: "Total", b: "", c: money(i.amount, c.currency), flag: true }], signed: null,
    };
  }
  if (f.entity === "rental") {
    const r = (await getRentals(id)).find((x) => x.id === f.entityId);
    if (r) return {
      from: r.contractor, place: `Contract ${r.contractNo}`, kind: f.type, number: r.serial, fields: [["Equipment", r.name], ["Serial number", r.serial], ["Issued", dMonthYear(f.addedOn!)], ["Valid until", f.expiresOn ? dMonthYear(f.expiresOn) : "No date"]],
      head: ["Checked", "", "Result"], rows: [{ a: "Equipment", b: "", c: "Passed" }, { a: "Load test", b: "", c: "Passed" }, { a: "Safety devices", b: "", c: "Passed" }], signed: null,
    };
  }
  return { from: f.belongsSub || s.company.name, place: "", kind: f.type, number: "", fields: [["Belongs to", f.belongsLabel], ["Added", f.addedOn ? dMonthYear(f.addedOn) : ""]], head: ["", "", ""], rows: [], signed: null };
}
