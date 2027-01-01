import type { Row } from "@/db";
import { rangeText } from "./bills";
import { plural } from "./format";
import { invoicePdf, type InvoicePaper } from "./pdf";

/** Puts an invoice on paper. `from` sends it, `to` pays it. */
export function paperOf(inv: Row<"invoices">, party: Row<"contractors">, co: Row<"companies">): InvoicePaper {
  const net = inv.amount + inv.credit - inv.taxes.reduce((n, t) => n + t.amount, 0), ours = party.side === "out";
  return {
    number: inv.number ?? "not sent yet", draft: inv.status === "draft", from: ours ? co.name : party.name, letterhead: ours ? co.letterhead : {}, to: ours ? party.name : co.name, toAddress: ours ? party.address : co.letterhead.address ?? null, contractNo: party.contractNo, sentOn: inv.sentOn, dueOn: inv.dueOn, currency: party.currency,
    lines: inv.lines.length ? inv.lines.map((l) => ({ text: l.text, sub: l.from && l.to ? [rangeText({ from: l.from, to: l.to }), l.days ? plural(l.days, "day") : ""].filter(Boolean).join(", ") : "", amount: l.amount })) : [{ text: inv.period, sub: "", amount: net }],
    net, taxes: inv.taxes, credit: inv.credit, total: inv.amount, note: inv.note,
  };
}
export async function invoiceFile(inv: Row<"invoices">, party: Row<"contractors">, co: Row<"companies">) {
  return { filename: `Invoice ${inv.number ?? "draft"}.pdf`, content: Buffer.from(await invoicePdf(paperOf(inv, party, co))) };
}
