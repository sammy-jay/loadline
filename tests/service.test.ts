import { beforeAll, describe, expect, it } from "vitest";
import { pair } from "./pair";
import { findings, getChecks } from "@/data/finder";
import { checkBill } from "@/lib/bills";
import { once } from "@/lib/once";
import { answerQuote } from "@/share/guest";

let x: Awaited<ReturnType<typeof pair>>, client: number, gear: number, crane: number, ticket: number, marlin: number, party: number;
const SIGN = "data:image/png;base64,iVBORw0KGgo=";
beforeAll(async () => {
  x = await pair(); marlin = (await x.as("tari")).company.id;
  client = (await x.act("crest", "contractor.add", { name: "Marlin Ridge Energy", service: "Operator", currency: "USD", contractValue: 0, contactName: "Tari Briggs", contactEmail: "tari@marlinridge.example" })).id;
  gear = (await x.act("crest", "equipment.save", { name: "Mobile crane, 60 t", serial: "MC-60", dayRate: 100000, currency: "USD", certificateOn: "2027-06-01" })).id;
});
describe("from quote to paid", () => {
  it("turns an accepted quote into a hire, once", async () => {
    const q = await x.act("crest", "quote.save", { contractorId: client, title: "Crane", currency: "USD", startOn: "2026-12-01", validUntil: "2027-01-05", lines: [{ text: "Mobile crane, 60 t", equipmentId: gear, days: 40, dayRate: 100000, quantity: 1 }] });
    await x.refused("crest", "quote.hire", { id: q.id, startOn: "2026-12-01" }, /accept/);
    await x.act("crest", "quote.send", { id: q.id, to: "tari@marlinridge.example" });
    await answerQuote(await x.linkIn("tari@marlinridge.example"), { accept: true, name: "Tari Briggs" });
    crane = (await x.act<{ ids: number[] }>("crest", "quote.hire", { id: q.id, startOn: "2026-12-01" })).ids[0];
    await x.refused("crest", "quote.hire", { id: q.id, startOn: "2026-12-01" }, /already on hire/);
    expect(await x.db.rentals.one({ id: crane })).toMatchObject({ endOn: "2027-01-09", equipmentId: gear, serial: "MC-60" });
  });
  it("does not hire out the same item twice, or one without a valid certificate", async () => {
    const again = { name: "Mobile crane", contractorId: client, serial: "MC-60", startOn: "2026-12-28", endOn: "2027-01-02", currency: "USD", dayRate: 1000, equipmentId: gear };
    await x.refused("crest", "rental.add", again, /already out/);
    const old = (await x.act("crest", "equipment.save", { name: "Winch", serial: "W-9", dayRate: 100, currency: "USD", certificateOn: "2026-12-01" })).id;
    await x.refused("crest", "rental.add", { ...again, serial: "W-9", equipmentId: old }, /certificate of Winch expired/);
  });
  it("locks a signed ticket, and a correction is a new version", async () => {
    const t = { contractorId: client, rentalId: crane, on: "2026-12-10", site: "Okun", work: "Pipe lift", people: ["Efe"], hours: 7.5, hourRate: 3333, extra: 1000, currency: "USD" };
    ticket = (await x.act("crest", "ticket.save", t)).id;
    await x.act("crest", "ticket.sign", { id: ticket, name: "Tari Briggs", image: SIGN });
    await x.refused("crest", "ticket.save", { ...t, id: ticket, hours: 9 }, /signed/);
    await x.refused("crest", "ticket.drop", { id: ticket }, /cannot be removed/);
    const next = (await x.act("crest", "ticket.correct", { id: ticket })).id;
    expect(await x.db.tickets.one({ id: ticket })).toMatchObject({ status: "signed", hours: 7.5, replacedBy: next });
    await x.act("crest", "ticket.drop", { id: next });
  });
  it("finds what nobody billed, and bills it once", async () => {
    const tips = await once(async () => findings(await x.who("crest")));
    expect(tips.map((t) => [t.kind, t.amount])).toEqual([["days", 2800000], ["ticket", 25998]]);
    const bill = { contractorId: client, to: "2026-12-20", rentalIds: [crane], ticketIds: [ticket], taxes: [{ name: "VAT", pct: 7.5 }] };
    const inv = (await x.act("crest", "invoice.make", bill)).id, row = (await x.db.invoices.one({ id: inv }))!;
    expect(row.lines.map((l) => l.amount)).toEqual([2000000, 25998]);
    expect(row.taxes[0].amount).toBe(151950); expect(row.amount).toBe(2025998 + 151950);
    await x.refused("crest", "invoice.make", bill, /already on an invoice/);
    await x.refused("crest", "invoice.make", { ...bill, ticketIds: [], to: "2026-12-20" }, /already on an invoice/);
    const next = (await x.act("crest", "invoice.make", { ...bill, ticketIds: [], to: "2026-12-28", taxes: [] })).id;
    expect((await x.db.invoices.one({ id: next }))!.lines).toMatchObject([{ from: "2026-12-21", to: "2026-12-28", days: 8, amount: 800000 }]);
    await x.act("crest", "invoice.void", { id: next });
    expect((await once(async () => findings(await x.who("crest")))).map((t) => t.amount)).toEqual([800000]);
    // Two people making the same invoice at the same moment: only one gets the days.
    const two = await Promise.allSettled([1, 2].map(() => x.act("crest", "invoice.make", { ...bill, ticketIds: [], to: "2026-12-28", taxes: [] })));
    expect(two.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await x.act<{ number: string }>("crest", "invoice.send", { id: inv, to: "tari@marlinridge.example", dueOn: "2027-01-20" })).number).toBe("INV-0001");
    const mail = (await x.db.messages.find({}, { sort: { id: -1 } }))[0];
    expect(mail.subject).toMatch(/Invoice INV-0001/); expect(mail.attachments?.[0].filename).toBe("Invoice INV-0001.pdf");
    await x.act("crest", "payment.record", { invoiceId: inv, amount: 1000000, paidOn: "2026-12-28" });
    await x.act("crest", "payment.record", { invoiceId: inv, amount: 1177948, paidOn: "2026-12-28" });
    await x.refused("crest", "payment.record", { invoiceId: inv, amount: 1, paidOn: "2026-12-28" }, /settled/);
  });
  it("keeps every record of a service company away from the others", async () => {
    const q = (await x.db.quotes.one({}))!, inv = (await x.db.invoices.one({ companyId: x.ids.crest }))!;
    for (const [name, payload] of [["equipment.save", { id: gear, name: "Mine", dayRate: 1, currency: "USD" }], ["equipment.retire", { id: gear }], ["quote.send", { id: q.id, to: "a@b.example" }], ["ticket.sign", { id: ticket, name: "Me", image: SIGN }], ["ticket.correct", { id: ticket }], ["invoice.send", { id: inv.id, dueOn: "2027-01-20" }], ["invoice.void", { id: inv.id }], ["invoice.chase", { id: inv.id, to: "a@b.example", message: "Pay" }], ["invoice.make", { contractorId: client, to: "2026-12-28", rentalIds: [crane], ticketIds: [] }]] as const) expect((await x.refused("other", name, payload)).status, name).toBe(404);
  });
});
describe("a bill checked by the one who pays", () => {
  it("is in both books when connected, and two extra days are flagged to the cent, disputed and settled", async () => {
    party = (await x.act("tari", "contractor.add", { name: "Crestline Lifting", service: "Cranes", contractNo: "C-77", currency: "USD", contractValue: 0 })).id;
    await x.act("crest", "rental.returned", { id: crane, on: "2026-12-28" });
    await x.act("crest", "link.invite", { id: client, email: "ops@marlin-ridge.example", who: "Ops" });
    await x.act("tari", "link.accept", { token: await x.linkIn("ops@marlin-ridge.example"), partyId: party });
    const hire = (await x.act("tari", "rental.add", { name: "Mobile crane, 60 t", contractorId: party, serial: "MC-60", startOn: "2026-12-01", endOn: "2026-12-20", currency: "USD", dayRate: 100000 })).id;
    await x.act("tari", "rental.returned", { id: hire, on: "2026-12-20" });
    const inv = (await x.act("tari", "invoice.add", { contractorId: party, number: "CL-9", period: "December", amount: 2200000, dueOn: "2027-01-20", lines: [{ kind: "hire", text: "Mobile crane", rentalId: hire, from: "2026-12-01", to: "2026-12-22", days: 22, amount: 2200000 }] })).id;
    const f = (await once(() => getChecks(marlin))).get(inv)!;
    expect(f).toMatchObject([{ kind: "days", amount: 200000 }]); expect(f[0].text).toMatch(/2 days too many on RN-\d+: 22 billed, 20 agreed. The hire ended on 20 Dec/);
    // Now one that came in through the app.
    const draft = (await x.db.invoices.find({ companyId: x.ids.crest, status: "draft" }))[0];
    await x.act("crest", "invoice.send", { id: draft.id, dueOn: "2027-01-25" });
    const twin = (await x.db.invoices.find({ companyId: marlin, number: "INV-0002" }))[0];
    expect(twin).toMatchObject({ contractorId: party, amount: 800000, twin: { companyId: x.ids.crest, invoiceId: draft.id } });
    await x.refused("tari", "invoice.void", { id: twin.id, reason: "No" }, /Only Crestline/);
    await x.act("tari", "invoice.dispute", { id: twin.id, amount: 300000, reason: "Three days too many" });
    await x.refused("tari", "dispute.accept", { id: twin.id, amount: 300000 }, /has to answer/);
    await x.act("crest", "dispute.offer", { id: draft.id, amount: 200000, text: "Two days." });
    await x.act("tari", "dispute.accept", { id: twin.id, amount: 200000 });
    for (const id of [twin.id, draft.id]) expect(await x.db.invoices.one({ id })).toMatchObject({ amount: 600000, credit: 200000, dispute: { state: "settled", credit: 200000 } });
    expect((await x.db.results.find({ companyId: marlin, kind: "dispute" })).map((r) => r.amount)).toEqual([200000]);
    expect((await x.db.talks.find({ companyId: marlin })).map((t) => t.mine)).toEqual([true, false, true]);
  });
  it("names extra days, a wrong rate and days billed before, each with its own amount", () => {
    const hire = { id: 1, code: "RN-1", name: "Crane", startOn: "2026-12-01", endOn: "2026-12-31", returnedOn: "2026-12-20", dayRate: 1000 };
    const line = (from: string, to: string, days: number, amount: number) => ({ kind: "hire" as const, text: "Crane", rentalId: 1, ticketId: null, from, to, days, amount });
    const bill = (id: number, lines: ReturnType<typeof line>[]) => ({ id, status: "open", number: `A-${id}`, period: "", lines });
    const check = (lines: ReturnType<typeof line>[], before: ReturnType<typeof bill>[] = []) => checkBill(bill(9, lines), [hire], before, "USD", "2026-12-28").map((f) => [f.kind, f.amount]);
    expect(check([line("2026-12-01", "2026-12-20", 20, 20000)])).toEqual([]);
    expect(check([line("2026-12-01", "2026-12-22", 22, 22000)])).toEqual([["days", 2000]]);
    expect(check([line("2026-12-01", "2026-12-20", 20, 22000)])).toEqual([["rate", 2000]]);
    expect(check([line("2026-12-01", "2026-12-20", 20, 20000)], [bill(1, [line("2026-12-01", "2026-12-05", 5, 5000)])])).toEqual([["twice", 5000]]);
    expect(check([{ ...line("2026-12-01", "2026-12-02", 2, 2000), rentalId: 5 }])).toEqual([["hire", 2000]]);
  });
});
