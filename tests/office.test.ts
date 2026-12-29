import { beforeAll, describe, expect, it } from "vitest";
import { eq, sample, t } from "./setup";
import { activityFor } from "./helpers";

let x: Awaited<ReturnType<typeof sample>>;
beforeAll(async () => { x = await sample(); });
const invoice = async (n: string) => (await x.db.select().from(t.invoices).where(eq(t.invoices.number, n)))[0];

describe("payments", () => {
  it("holds people to their approval limit and to what is owed", async () => {
    const inv = await invoice("KL-318");
    const pay = (amount: number, paidOn = "2026-12-28") => ({ invoiceId: inv.id, amount, paidOn });
    await x.refused("sola", "payment.record", pay(100), /role/);
    await x.refused("nkem", "payment.record", pay(1000100), /approval limit of \$10,000/);
    await x.refused("tari", "payment.record", pay(inv.amount + 1), /still owed/);
    await x.refused("tari", "payment.record", pay(100, "2026-12-29"), /future/);
    expect(await x.act("nkem", "payment.record", pay(1000000))).toEqual({ left: inv.amount - 1000000 });
    expect(await x.act("tari", "payment.record", pay(inv.amount - 1000000))).toEqual({ left: 0 });
    await x.refused("tari", "payment.record", pay(100), /settled/);
  });
  it("puts an old due date back from the log", async () => {
    const [inv] = (await x.db.select().from(t.invoices)).filter((i) => i.dueOn > "2027-01-01"), was = inv.dueOn;
    await x.act("nkem", "invoice.due", { id: inv.id, dueOn: "2027-02-01" });
    const row = await activityFor(x.db, "due date changed");
    await x.refused("ebi", "activity.undo", { id: row.id }, /role/);
    await x.act("nkem", "activity.undo", { id: row.id });
    expect((await x.db.select().from(t.invoices).where(eq(t.invoices.id, inv.id)))[0].dueOn).toBe(was);
    await x.refused("nkem", "activity.undo", { id: row.id }, /cannot be put back/);
  });
});

describe("one company cannot touch another", () => {
  it("says the record was not found", async () => {
    const [co] = await x.db.insert(t.companies).values({ name: "Other", field: "Other field", fxRate: 1500 }).returning();
    const [con] = await x.db.insert(t.contractors).values({ companyId: co.id, name: "Theirs", shortName: "Theirs", service: "Cranes", contractNo: "X-1", currency: "USD" }).returning();
    const [inv] = await x.db.insert(t.invoices).values({ companyId: co.id, contractorId: con.id, period: "May", amount: 100, dueOn: "2026-12-01" }).returning();
    await x.refused("tari", "payment.record", { invoiceId: inv.id, amount: 100, paidOn: "2026-12-28" }, /not found/);
    await x.refused("tari", "rental.add", { name: "Crane", contractorId: con.id, serial: "1", startOn: "2026-12-01", endOn: "2026-12-30", currency: "USD", dayRate: 1 }, /not found/);
  });
});

describe("team", () => {
  it("only lets a super admin change people, and never removes the last one", async () => {
    await x.refused("dayo", "team.invite", { name: "New Person", email: "new@marlinridge.example", role: "Field", siteId: null }, /role/);
    await x.act("tari", "team.invite", { name: "New Person", email: "new@marlinridge.example", role: "Field", siteId: null });
    await x.refused("tari", "team.invite", { name: "New Person", email: "new@marlinridge.example", role: "Field", siteId: null });
    const tari = (await x.as("tari")).user.id;
    await x.refused("tari", "team.remove", { id: tari });
  });
});
