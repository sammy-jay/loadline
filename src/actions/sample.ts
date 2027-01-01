import { action, Refuse, z, type Ctx } from "./engine";
import type { InvoiceLine, Side } from "@/db/schema";
import { addDays, monthName, moment } from "@/lib/dates";
import { hireCost } from "@/lib/hire";
import { sidesOf } from "@/lib/sides";

const KINDS = ["contractors", "rentals", "invoices", "payments", "stock", "movements", "tanks", "agoDays", "equipment", "tickets", "quotes", "budgets", "requests"] as const;
type Kind = (typeof KINDS)[number];

/** Invented records to look around with. What was put in is written down, so taking it out never touches anything else. */
async function fill(c: Ctx, side: Side, put: (k: Kind, rows: object[]) => Promise<{ id: number }[]>) {
  const own = { companyId: c.companyId }, d = (n: number) => addDays(c.on, n), site = (c.s.sites.find((x) => x.kind === "field") ?? c.s.sites[0]).id;
  const hire = (id: number, name: string, from: number, to: number, last?: number): InvoiceLine => ({ kind: "hire", text: name, rentalId: id, ticketId: null, from: d(from), to: d(to), days: last ?? to - from + 1, amount: 0 });
  if (side === "in") {
    const [a, b] = await put("contractors", [
      { ...own, name: "Bluewater Lifting (sample)", shortName: "Bluewater", service: "Cranes and lifting", contractNo: "S-CRN-01", currency: "USD", contractValue: 30000000, contactName: "Ada Sample", contactEmail: null, endsOn: d(25) },
      { ...own, name: "Delta Rentals (sample)", shortName: "Delta", service: "General equipment", contractNo: "S-EQP-02", currency: "NGN", contractValue: 9000000000, contactName: "Ben Sample", contactEmail: null },
    ]);
    const [crane, , light, tank] = await put("rentals", [
      { ...own, code: "RN-9001", name: "Crawler crane, 80 t", shortName: "Crawler crane", contractorId: a.id, siteId: site, serial: "SMP-CC-80", startOn: d(-88), endOn: d(-8), currency: "USD", dayRate: 145000, standbyRate: 90000 },
      { ...own, code: "RN-9002", name: "Forklift, 10 t", shortName: "Forklift", contractorId: b.id, siteId: site, serial: "SMP-FL-10", startOn: d(-21), endOn: d(8), currency: "NGN", dayRate: 36000000 },
      { ...own, code: "RN-9003", name: "Light towers, 4 off", shortName: "Light towers", contractorId: b.id, siteId: site, serial: "SMP-LT-04", startOn: d(-40), endOn: d(20), currency: "NGN", dayRate: 9000000, standbyRate: 6000000, marks: [{ from: d(-13), to: "2999-12-31", type: "standby" }] },
      { ...own, code: "RN-9004", name: "Mud tanks, 500 bbl", shortName: "Mud tanks", contractorId: a.id, siteId: site, serial: "SMP-MT-50", startOn: d(-50), endOn: d(-20), returnedOn: d(-20), currency: "USD", dayRate: 38000 },
    ]);
    void light;
    const bill = { ...hire(tank.id, "Mud tanks, 500 bbl, RN-9004", -50, -18), amount: 33 * 38000 };
    await put("invoices", [
      { ...own, contractorId: a.id, number: "S-1041", period: `${monthName(d(-30))} ${d(-30).slice(0, 4)}`, amount: 33 * 38000, dueOn: d(-5), lines: [bill] },
      { ...own, contractorId: a.id, number: "S-1052", period: `${monthName(d(-30))} ${d(-30).slice(0, 4)}`, amount: 30 * 145000, dueOn: d(6), lines: [{ ...hire(crane.id, "Crawler crane, 80 t, RN-9001", -88, -59), amount: 30 * 145000 }] },
      { ...own, contractorId: b.id, number: "S-0207", period: `${monthName(d(-10))} ${d(-10).slice(0, 4)}`, amount: 250000000, dueOn: d(14) },
    ]);
    await put("stock", [
      { ...own, siteId: site, code: "MAT-9001", name: "Barite, 50 kg", shortName: "Barite", unit: "bags", serial: "SMP-BAR", onHand: 420, minimum: 600, changedAt: c.at, changedBy: c.s.user.name },
      { ...own, siteId: site, code: "MAT-9002", name: "Casing, 13 3/8 in", shortName: "Casing", unit: "joints", serial: "SMP-CSG", onHand: 180, minimum: 120, changedAt: c.at, changedBy: c.s.user.name },
      { ...own, siteId: site, code: "MAT-9003", name: "Drill bits, 12 1/4 in", shortName: "Drill bits", unit: "off", serial: "SMP-BIT", onHand: 6, minimum: 4, changedAt: c.at, changedBy: c.s.user.name },
    ]);
    await put("budgets", [{ ...own, name: "Well 7 (sample)", what: "well", amount: 20000000, currency: "USD", startOn: d(-90) }]);
    await put("requests", [{ ...own, number: "RQ-9001", siteId: site, what: "hire", title: "Air compressor, 750 cfm", quantity: 1, unit: "off", neededOn: d(5), days: 14, cost: 420000, currency: "USD", reason: "The one on site is out for repair", byId: 0, by: "Ada Sample", at: c.at }]);
    return;
  }
  const [a, b] = await put("contractors", [
    { ...own, side: "out", name: "Palm Ridge Energy (sample)", shortName: "Palm Ridge", service: "Operator, land wells", contractNo: "S-MSA-11", currency: "USD", contactName: "Chi Sample", contactEmail: null },
    { ...own, side: "out", name: "Creek Oil (sample)", shortName: "Creek", service: "Operator, swamp wells", contractNo: "S-MSA-14", currency: "NGN", contactName: "Dan Sample", contactEmail: null },
  ]);
  const gear = (n: number, name: string, serial: string, category: string, dayRate: number, more: object = {}) => ({ ...own, code: `EQ-${9000 + n}`, name, serial, category, dayRate, currency: "USD", place: "Base", ...more });
  const [crane, tank, pump] = await put("equipment", [
    gear(1, "Crawler crane, 80 t", "SMP-CC-80", "Lifting", 145000, { standbyRate: 90000, price: 48000000, certificateOn: d(12), serviceDueOn: d(20), boughtOn: d(-700) }),
    gear(2, "Mud tanks, 500 bbl", "SMP-MT-50", "Tanks", 38000, { price: 9000000, certificateOn: d(200), boughtOn: d(-900) }),
    gear(3, "Cement pump", "SMP-CP-02", "Pumping", 210000, { price: 62000000, certificateOn: d(-3), boughtOn: d(-400) }),
  ]);
  void pump;
  const terms = { startOn: d(-60), endOn: d(10), returnedOn: null, dayRate: 145000 };
  const [one] = await put("rentals", [
    { ...own, side: "out", code: "RN-9011", name: "Crawler crane, 80 t", shortName: "Crawler crane", contractorId: a.id, serial: "SMP-CC-80", startOn: d(-60), endOn: d(10), currency: "USD", dayRate: 145000, standbyRate: 90000, equipmentId: crane.id },
    { ...own, side: "out", code: "RN-9012", name: "Mud tanks, 500 bbl", shortName: "Mud tanks", contractorId: a.id, serial: "SMP-MT-50", startOn: d(-70), endOn: d(-34), returnedOn: d(-34), currency: "USD", dayRate: 38000, equipmentId: tank.id },
  ]);
  const cost = hireCost(terms, c.on, d(-60), d(-31)), line = { ...hire(one.id, "Crawler crane, 80 t, RN-9011", -60, -31), days: cost.days, amount: cost.cost };
  const [inv] = await put("invoices", [
    { ...own, contractorId: a.id, number: "INV-9001", period: `${monthName(d(-31))} ${d(-31).slice(0, 4)}`, amount: line.amount, dueOn: d(-4), sentOn: d(-30), lines: [line] },
  ]);
  await put("payments", [{ ...own, invoiceId: inv.id, amount: 1000000, paidOn: d(-6), reference: "SAMPLE" }]);
  const job = { ...own, site: "Well 7", people: ["Efe Sample", "Uche Sample"], by: c.s.user.name, currency: "USD", at: c.at };
  await put("tickets", [
    { ...job, number: "JT-9001", contractorId: a.id, on: d(-9), work: "Pressure test of the cement lines", hours: 9, hourRate: 8500, extra: 0, status: "signed", signature: { name: "Chi Sample", role: "Site lead", at: moment(d(-9), "17:20"), image: "", place: null } },
    { ...job, number: "JT-9002", contractorId: b.id, on: d(-2), work: "Crane move to the second pad", hours: 6, hourRate: 9000000, currency: "NGN", extra: 0 },
  ]);
  await put("quotes", [{ ...own, number: "QT-9001", contractorId: b.id, title: "Tank hire for the next campaign", currency: "NGN", lines: [{ text: "Mud tanks, 500 bbl", equipmentId: null, days: 30, dayRate: 55000000, quantity: 1 }], startOn: d(14), validUntil: d(21), by: c.s.user.name }]);
}

export const sampleActions = {
  "sample.add": action({
    need: ["People and roles", "Full"], input: z.object({}),
    async run(c) {
      if (c.s.company.sampleAt) throw new Refuse("The sample data is already there");
      for (const k of ["contractors", "rentals", "stock", "equipment"] as const) if (await c.tx[k].count({ companyId: c.companyId })) throw new Refuse("You already have records of your own, so sample data would only get in the way");
      const ids: Record<string, number[]> = {};
      const put = async (k: Kind, rows: object[]) => { const made = (await c.tx[k].addAll(rows as never)) as { id: number }[]; (ids[k] ??= []).push(...made.map((r) => r.id)); return made; };
      for (const side of sidesOf(c.s.company.kind)) await fill(c, side, put);
      await c.tx.samples.put({ id: c.companyId }, { ids });
      await c.tx.companies.set({ id: c.companyId }, { sampleAt: c.at });
      await c.log({ title: "Sample data added", sub: "Settings", before: null, after: "Invented records to look around with", kind: "added", area: "Settings", entity: "settings" });
    },
  }),
  "sample.remove": action({
    need: ["People and roles", "Full"], input: z.object({}),
    async run(c) {
      const had = await c.tx.samples.one({ id: c.companyId });
      if (!had) throw new Refuse("There is no sample data here");
      const of = (k: Kind) => had.ids[k] ?? [], mine = { companyId: c.companyId };
      // Someone may have written something of their own on a sample record. Then it is only there because of the sample, so it goes with it, except a shared hire.
      const gone = (await c.tx.rentals.find(mine)).filter((r) => of("rentals").includes(r.id) || of("contractors").includes(r.contractorId));
      if (gone.some((r) => r.shareId)) throw new Refuse("You shared a sample hire with another company. Stop sharing it first.");
      const bills = (await c.tx.invoices.find(mine)).filter((i) => of("invoices").includes(i.id) || of("contractors").includes(i.contractorId)).map((i) => i.id);
      if (bills.length) { await c.tx.payments.remove({ ...mine, invoiceId: { $in: bills } }); await c.tx.talks.remove({ ...mine, invoiceId: { $in: bills } }); await c.tx.invoices.remove({ ...mine, id: { $in: bills } }); }
      if (gone.length) { const ids = gone.map((r) => r.id); await c.tx.history.remove({ ...mine, entity: "rental", entityId: { $in: ids } }); await c.tx.rentals.remove({ ...mine, id: { $in: ids } }); await c.tx.results.remove({ ...mine, rentalId: { $in: ids } }); }
      for (const k of ["tickets", "quotes"] as const) if (of("contractors").length) await c.tx[k].remove({ ...mine, contractorId: { $in: of("contractors") } });
      if (of("stock").length) await c.tx.movements.remove({ ...mine, stockId: { $in: of("stock") } });
      for (const k of KINDS) if (of(k).length) await c.tx[k].remove({ ...mine, id: { $in: of(k) } } as never);
      await c.tx.samples.remove({ id: c.companyId });
      await c.tx.companies.set({ id: c.companyId }, { sampleAt: null });
      await c.log({ title: "Sample data removed", sub: "Settings", before: "Invented records", after: "Only your own records are left", kind: "removed", area: "Settings", entity: "settings" });
    },
  }),
};
