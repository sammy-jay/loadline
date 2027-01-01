import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sample } from "./setup";
import { signNew, signOld, signStripe, startDesk } from "./desk";
import { Refuse } from "@/actions/engine";
import { newCompany } from "@/actions/new-company";
import { fromPaystack, fromStripe } from "@/billing/keys";
import { forgetCard, refunded, runBilling, settle, startPayment } from "@/billing/bills";
import { isLocked, readPlan, standingOf, working } from "@/billing/state";
import { views as pages } from "@/data/views";
import { loadShell } from "@/data/shell";
import type { Provider } from "@/db/schema";
import { addDays } from "@/lib/dates";
import { pack } from "@/lib/pack";
import { monthsOn, nextPeriod, priceOf, standing } from "@/lib/plan";
import { receiptPdf } from "@/lib/pdf";
import { runOwner } from "@/owner/actions";
import type { Owner } from "@/owner/auth";
import { readOwnerView } from "@/owner/views";

const PRICE = 6000000, DAY = "2026-12-28", at = (day: string, time = "14:54") => { process.env.TEST_NOW = `${day}T${time}:00+01:00`; };
const terms = { startedOn: "2026-12-01", trialDays: 7, graceDays: 7 };

describe("the rules", () => {
  it("counts a month from any day", () => {
    expect(monthsOn("2027-01-31", 1)).toBe("2027-02-28"); expect(monthsOn("2027-02-28", 1, 31)).toBe("2027-03-31"); expect(monthsOn("2028-01-31", 1)).toBe("2028-02-29"); expect(monthsOn("2026-12-15", 12)).toBe("2027-12-15"); expect(monthsOn("2027-01-01", 1)).toBe("2027-02-01");
  });
  it("never loses the day of the month a company started on", () => {
    let own = { trialEndsOn: "2027-01-30", paidUntil: null as string | null, free: false, day: null as number | null };
    const ends = []; for (let n = 0; n < 4; n++) { const x = nextPeriod(terms, own, own.paidUntil ?? "2027-01-30", 1); own = { ...own, paidUntil: x.until, day: x.day }; ends.push([x.from, x.until]); }
    expect(ends).toEqual([["2027-01-31", "2027-02-27"], ["2027-02-28", "2027-03-30"], ["2027-03-31", "2027-04-29"], ["2027-04-30", "2027-05-30"]]);
  });
  it("goes from free days to due to read-only", () => {
    const own = { trialEndsOn: "2026-12-20", paidUntil: null, free: false }, on = (d: string) => standing(terms, own, d);
    expect(on("2026-12-20")).toMatchObject({ state: "trial", until: "2026-12-20", lockOn: "2026-12-28" });
    expect(on("2026-12-21").state).toBe("due"); expect(on("2026-12-27").state).toBe("due"); expect(on("2026-12-28").state).toBe("locked");
    expect(standing({ ...terms, startedOn: null }, own, "2027-05-01").state).toBe("off"); expect(standing(terms, { ...own, free: true }, "2027-05-01").state).toBe("free");
    expect(standing(terms, null, "2026-12-08").state).toBe("trial"); expect(standing(terms, null, "2026-12-09").state).toBe("due"); expect(standing(terms, { ...own, paidUntil: "2027-01-20" }, "2027-01-20").state).toBe("paid");
  });
  it("starts today after being read-only, and joins on otherwise", () => {
    const own = { trialEndsOn: null, paidUntil: "2026-12-10", free: false, day: 11 };
    expect(nextPeriod(terms, own, "2026-12-15", 1)).toMatchObject({ from: "2026-12-11", until: "2027-01-10" });
    expect(nextPeriod(terms, own, "2027-02-05", 1)).toMatchObject({ from: "2027-02-05", until: "2027-03-04" });
  });
  it("keeps the lower price for renewals during the first week", () => {
    const p = { ngn: 7000000, usd: null, oldNgn: PRICE, oldUsd: null, changedOn: "2026-12-28" };
    expect(priceOf(p, "paystack").amount).toBe(7000000); expect(priceOf(p, "paystack", "2027-01-03").amount).toBe(PRICE); expect(priceOf(p, "paystack", "2027-01-04").amount).toBe(7000000);
    expect(priceOf({ ...p, ngn: 5000000 }, "paystack", "2026-12-29").amount).toBe(5000000); expect(priceOf({ ...p, usd: 4000 }, "stripe")).toEqual({ currency: "USD", amount: 4000 });
  });
});

describe("messages from the providers", () => {
  const body = '{"event":"charge.success"}', H = (h: Record<string, string>) => new Headers(h), old = Math.floor(Date.now() / 1000) - 400;
  beforeAll(() => { Object.assign(process.env, { PAYSTACK_SECRET_KEY: "sk_test_abc", STRIPE_SECRET_KEY: "sk_test_def", STRIPE_WEBHOOK_SECRET: "whsec_s", PAYSTACK_WEBHOOK_SECRET: "" }); });
  it("are only believed with the right signature", () => {
    expect(fromPaystack(body, H(signOld(body, "sk_test_abc")))).toBe(true); expect(fromPaystack(body, H(signOld(body, "sk_test_other")))).toBe(false); expect(fromPaystack(body + " ", H(signOld(body, "sk_test_abc")))).toBe(false); expect(fromPaystack(body, H({}))).toBe(false);
    expect(fromStripe(body, H(signStripe(body, "whsec_s")))).toBe(true); expect(fromStripe(body, H(signStripe(body, "whsec_x")))).toBe(false); expect(fromStripe(body, H(signStripe(body, "whsec_s", old)))).toBe(false); expect(fromStripe(body, H({ "stripe-signature": "t=,v1=" }))).toBe(false);
  });
  it("need the newer Paystack signature once its secret is filled in", () => {
    process.env.PAYSTACK_WEBHOOK_SECRET = "whsec_p";
    expect(fromPaystack(body, H(signNew(body, "whsec_p")))).toBe(true); expect(fromPaystack(body, H(signOld(body, "sk_test_abc")))).toBe(false); expect(fromPaystack(body, H(signNew(body, "whsec_p", old)))).toBe(false);
    process.env.PAYSTACK_WEBHOOK_SECRET = "";
  });
  it("are never believed while nothing is connected", () => {
    process.env.STRIPE_WEBHOOK_SECRET = ""; process.env.PAYSTACK_SECRET_KEY = "";
    expect(fromStripe(body, H(signStripe(body, "")))).toBe(false); expect(fromPaystack(body, H(signOld(body, "")))).toBe(false);
  });
});

describe("paying", () => {
  let x: Awaited<ReturnType<typeof sample>>, desk: Awaited<ReturnType<typeof startDesk>>;
  const me = { id: 1, name: "Ada Owner", email: "ada@loadline.example", session: "s" } as Owner;
  const owner = async (name: string, payload: unknown) => (await runOwner(me, name, payload)).result as never;
  const nope = async (run: () => Promise<unknown>, says: RegExp, status?: number) => { const e = await run().then(() => null, (e) => e); expect(e).toBeInstanceOf(Refuse); expect((e as Refuse).message).toMatch(says); if (status) expect((e as Refuse).status).toBe(status); };
  const buy = async (provider: Provider = "paystack", o: { months?: number; auto?: boolean; amount?: number } = {}) => { const months = o.months ?? 1; const { url } = await startPayment(await x.as("tari"), { provider, months, auto: o.auto ?? false, amount: o.amount ?? PRICE * months }), reference = url.split("/").pop()!; return { reference, pay: desk.pays.get(reference)!, row: (await x.db.charges.one({ reference }))! }; };
  const paid = async (provider: Provider = "paystack", o: Parameters<typeof buy>[1] = {}) => { const b = await buy(provider, o); b.pay.status = "paid"; return { ...b, row: (await settle(x.db, b.row.id))! }; };
  const bill = () => standingOf(x.db, 1), mails = () => x.db.messages.find({ companyId: 1 }, { sort: { id: 1 } }), send = (route: Provider, body: string, headers: Record<string, string>) => import(`../src/app/api/hooks/${route}/route.ts`).then((m) => m.POST(new Request("http://loadline.test/x", { method: "POST", body, headers })) as Response).catch((e) => { throw e; });
  beforeAll(async () => { x = await sample(); desk = await startDesk(); });
  afterAll(() => desk.stop());
  beforeEach(async () => {
    at(DAY); desk.next.card = "ok"; desk.calls.length = 0; desk.pays.clear();
    Object.assign(process.env, { PAYSTACK_SECRET_KEY: "sk_test_abc", STRIPE_SECRET_KEY: "sk_test_def", STRIPE_WEBHOOK_SECRET: "whsec_s", PAYSTACK_API: desk.home, STRIPE_API: desk.home });
    for (const t of ["charges", "billing", "plan", "messages"]) await x.db.raw.collection(t).deleteMany({});
    await x.db.plan.put({ id: "plan" }, { startedOn: "2026-12-20" }); await x.db.billing.add({ id: 1, trialEndsOn: "2027-01-02" });
  });

  it("opens the provider's page, and the paid month joins on to the free days", async () => {
    const { pay, row } = await buy();
    expect(pay).toMatchObject({ amount: PRICE, currency: "NGN", email: "tari@marlinridge.example" }); expect(row).toMatchObject({ status: "open", live: false, companyId: 1 });
    expect(desk.calls[0].auth).toBe("Bearer sk_test_abc"); expect(pay.back).toContain(`http://loadline.test/billing?paid=${row.reference}`);
    expect((await settle(x.db, row.id))!.status).toBe("open"); expect((await bill()).state).toBe("trial");
    pay.status = "paid";
    expect(await settle(x.db, row.id)).toMatchObject({ status: "paid", from: "2027-01-03", until: "2027-02-02", how: "Bank transfer" });
    expect(await bill()).toMatchObject({ until: "2027-02-02" });
    const [m] = (await mails()).filter((m) => m.subject.startsWith("Receipt")); expect(m.body).toContain("₦60,000"); expect(m.to).not.toContain("ebi@");
    expect((await receiptPdf((await x.db.charges.one({ id: row.id }))!)).length).toBeGreaterThan(800);
  });
  it("counts a payment once, however many times the news arrives at the same moment", async () => {
    for (const p of ["paystack", "stripe"] as const) {
      const before = (await bill()).until!, { pay, row } = await buy(p); pay.status = "paid";
      await Promise.all(Array.from({ length: 8 }, () => settle(x.db, row.id)));
      expect((await bill()).until).toBe(addDays(monthsOn(addDays(before, 1), 1), -1));
    }
    expect((await mails()).filter((m) => m.subject.startsWith("Receipt")).length).toBe(2 * new Set((await mails()).map((m) => m.to)).size);
  });
  it("does not count less money, another currency, a test payment or somebody else's payment", async () => {
    for (const [change, says] of [[{ amount: PRICE - 1 }, /Only/], [{ currency: "USD" }, /USD/], [{ live: true }, /test payment/], [{ reference: "LL-other" }, /another payment/]] as const) {
      const { pay, row } = await buy(); Object.assign(pay, { status: "paid" }, change);
      expect(await settle(x.db, row.id)).toMatchObject({ status: "failed", error: expect.stringMatching(says), until: null });
    }
    expect(await bill()).toMatchObject({ state: "trial", until: "2027-01-02" });
    expect((await readOwnerView(me, "overview"))!.data.needs.filter((n) => n.title.includes("not counted")).length).toBe(4);
  });
  it("works the price out itself and refuses another one", async () => {
    await nope(() => buy("paystack", { amount: 100 }), /price has just changed/, 409); await nope(() => buy("paystack", { months: 2 }), /how many months/); await nope(() => buy("paystack", { months: -1 }), /how many months/);
    expect(desk.calls).toHaveLength(0);
    expect((await paid("paystack", { months: 12 })).row).toMatchObject({ amount: PRICE * 12, until: "2028-01-02" });
  });
  it("charges dollars through Stripe when there is a dollar price", async () => {
    await x.db.plan.set({ id: "plan" }, { usd: 4000 });
    expect((await buy("stripe", { amount: 4000 })).pay).toMatchObject({ amount: 4000, currency: "USD" });
  });
  it("says so when a provider is away, and charges nothing", async () => {
    desk.next.card = "down"; await nope(() => buy(), /did not answer. Nothing was charged/, 502);
    process.env.STRIPE_SECRET_KEY = "pk_live_wrong"; await nope(() => buy("stripe"), /not available/);
    expect((await bill()).until).toBe("2027-01-02");
  });
  it("takes a signed message only as a hint and asks the provider", async () => {
    const { pay, row } = await buy(), body = JSON.stringify({ event: "charge.success", data: { reference: row.reference, amount: PRICE, status: "success" } });
    expect((await send("paystack", body, signOld(body, "sk_test_wrong"))).status).toBe(401); expect(desk.calls.filter((c) => c.path.includes("verify"))).toHaveLength(0);
    // Signed, but Paystack itself says nothing was paid.
    await send("paystack", body, signOld(body, "sk_test_abc")).catch(() => {}); expect((await x.db.charges.one({ id: row.id }))!.status).toBe("open");
    pay.status = "paid"; await send("paystack", body, signOld(body, "sk_test_abc")).catch(() => {}); expect((await x.db.charges.one({ id: row.id }))!.status).toBe("paid");
    const two = await buy("stripe"); two.pay.status = "paid"; const event = JSON.stringify({ type: "checkout.session.completed", data: { object: { client_reference_id: two.reference } } });
    await send("stripe", event, signStripe(event, "whsec_s")).catch(() => {}); expect((await x.db.charges.one({ id: two.row.id }))!.status).toBe("paid");
  });
  it("finds a payment by itself when the message got lost", async () => {
    const { pay, row } = await buy(); pay.status = "paid"; await runBilling(); expect((await x.db.charges.one({ id: row.id }))!.status).toBe("open");
    at(DAY, "14:58"); await runBilling(); expect((await x.db.charges.one({ id: row.id }))!.status).toBe("paid");
  });
  it("lets go of a page nobody finished, and still counts it when it is paid later", async () => {
    const { pay, row } = await buy(); at("2027-01-01"); await runBilling(); expect((await x.db.charges.one({ id: row.id }))!.status).toBe("lapsed");
    pay.status = "paid"; expect((await settle(x.db, row.id))!.status).toBe("paid");
  });
  it("keeps the card only when the payer agreed", async () => {
    await paid("stripe"); expect((await bill()).own!.card).toBeNull();
    await paid("stripe", { auto: true }); expect((await bill()).own!.card).toMatchObject({ provider: "stripe", name: "Visa ending 4242", customer: "cus_1" });
    await paid("paystack", { auto: true, months: 1 }); expect((await bill()).own!.card).toMatchObject({ provider: "paystack", name: "Visa ending 4081" });
  });

  for (const p of ["paystack", "stripe"] as const) describe(`renewing with ${p}`, () => {
    const ready = async () => { await paid(p, { auto: true }); expect((await bill()).until).toBe("2027-02-02"); await x.db.messages.remove({}); };
    const tries = () => x.db.charges.find({ kind: "renewal" }, { sort: { id: 1 } });
    it("tells people first, then charges once", async () => {
      await ready();
      at("2027-01-29", "09:00"); await runBilling(); expect(await mails()).toHaveLength(0);
      at("2027-01-30", "09:00"); await runBilling(); await runBilling(); const told = await mails(); expect(told.map((m) => m.subject)).toContain("Rigvara renews soon"); expect(new Set(told.map((m) => m.to)).size).toBe(told.length);
      expect(await tries()).toHaveLength(0);
      at("2027-02-02", "07:00"); await runBilling(); expect(await tries()).toHaveLength(0);
      at("2027-02-02", "09:00"); await Promise.all([runBilling(), runBilling(), runBilling()]); await runBilling();
      expect(await tries()).toMatchObject([{ status: "paid", from: "2027-02-03", until: "2027-03-02" }]); expect(await bill()).toMatchObject({ state: "paid", until: "2027-03-02" });
      expect([...desk.pays.values()].filter((y) => y.status === "paid")).toHaveLength(2);
    });
    it("does not charge twice when the answer was lost", async () => {
      await ready(); at("2027-02-02", "09:00"); desk.next.card = "lost"; await runBilling(); expect(await tries()).toMatchObject([{ status: "open" }]);
      desk.next.card = "ok"; at("2027-02-02", "09:06"); await runBilling(); at("2027-02-02", "09:07"); await runBilling();
      expect(await tries()).toMatchObject([{ status: "paid" }]); expect([...desk.pays.values()]).toHaveLength(2); expect((await bill()).until).toBe("2027-03-02");
    });
    it("sends it again when it never arrived", async () => {
      await ready(); at("2027-02-02", "09:00"); desk.next.card = "down"; await runBilling(); expect(await tries()).toMatchObject([{ status: "open" }]); expect([...desk.pays.values()]).toHaveLength(1);
      desk.next.card = "ok"; at("2027-02-02", "09:06"); await runBilling(); expect(await tries()).toMatchObject([{ status: "paid" }]);
    });
    it("tries a refused card four times over six days, then locks, and opens again when paid", async () => {
      await ready(); desk.next.card = "declined"; for (let n = 0; n <= 12; n++) { at(addDays("2027-02-02", n), "09:00"); await runBilling(); await runBilling(); }
      const all = await tries(); expect(all.map((c) => c.at.toISOString().slice(0, 10))).toEqual(["2027-02-02", "2027-02-04", "2027-02-06", "2027-02-08"]); expect(all.every((c) => c.status === "failed" && /Insufficient/.test(c.error!))).toBe(true);
      const said = (await mails()).filter((m) => m.to.includes("tari@")).map((m) => m.subject); expect(said.filter((s) => s === "We could not renew Rigvara")).toHaveLength(4); expect(said.filter((s) => s.includes("read-only"))).toHaveLength(1);
      expect(await isLocked(x.db, 1)).toBe(true);
      expect((await paid(p)).row.from).toBe("2027-02-14"); expect(await isLocked(x.db, 1)).toBe(false);
    });
    it("stops when the card is removed", async () => {
      await ready(); await forgetCard(await x.as("tari")); expect(desk.calls.at(-1)!.path).toMatch(/deactivate|detach/); expect((await bill()).own!.card).toBeNull();
      at("2027-02-02", "09:00"); await runBilling(); expect(await tries()).toHaveLength(0); await nope(async () => forgetCard(await x.as("tari")), /no saved card/);
    });
  });
  it("does not use a saved card after the key changed from test to live", async () => {
    await paid("paystack", { auto: true }); process.env.PAYSTACK_SECRET_KEY = "sk_live_abc"; at("2027-02-02", "09:00"); await runBilling(); expect(await x.db.charges.count({ kind: "renewal" })).toBe(0);
  });

  it("only lets people read once it is overdue", async () => {
    at("2027-01-10"); expect((await bill()).state).toBe("locked");
    const no = await x.refused("tari", "settings.rate", { fxRate: 1600 }, /read-only/); expect(no.status).toBe(402);
    expect((await loadShell(await x.as("ebi"))).billing.state).toBe("locked"); await x.act("tari", "alerts.read", { keys: [] });
    const sola = (await x.db.users.one({ email: "sola@marlinridge.example" }))!; await x.act("tari", "team.remove", { id: sola.id }); expect((await x.db.users.one({ id: sola.id }))!.status).toBe("removed");
    expect((await working(x.db)).map((c) => c.id)).not.toContain(1);
    await paid(); expect((await working(x.db)).map((c) => c.id)).toContain(1);
  });
  it("shows the bill to super admins and finance only, and never a code of the card", async () => {
    await paid("paystack", { auto: true });
    const page = await pages.billing.load(await x.as("tari"), {} as never); expect(page!.card!.name).toBe("Visa ending 4081"); expect(pack(page)).not.toMatch(/AUTH_|CUS_|sk_test|LL-/);
    const own = pack([await readOwnerView(me, "billing"), await readOwnerView(me, "company", { id: "1" })]); expect(own).not.toMatch(/AUTH_|CUS_|sk_test|whsec/); expect(own).toContain("LL-");
    expect((await loadShell(await x.as("ebi"))).can.pay).toBe(false); expect((await loadShell(await x.as("tari"))).can.pay).toBe(true);
  });
  it("writes refunds down once", async () => {
    const { row } = await paid(); const now = async () => (await x.db.charges.one({ id: row.id }))!;
    await refunded(x.db, row, { add: 1000000, id: "r1" }); await refunded(x.db, row, { add: 1000000, id: "r1" }); expect(await now()).toMatchObject({ status: "paid", refunded: 1000000 });
    await refunded(x.db, row, { total: PRICE }); await refunded(x.db, row, { total: PRICE }); expect(await now()).toMatchObject({ status: "refunded", refunded: PRICE });
  });

  describe("the owner", () => {
    it("starts charging with free days for everyone", async () => {
      await owner("billing.stop", {}); expect((await bill()).state).toBe("off"); await nope(() => buy(), /nothing to pay/); await nope(() => owner("billing.stop", {}), /already/);
      await x.db.raw.collection("billing").deleteMany({}); at("2027-06-01"); await owner("billing.start", { tell: true }); await nope(() => owner("billing.start", { tell: true }), /already/);
      expect(await bill()).toMatchObject({ state: "trial", until: "2027-06-08" }); expect((await mails()).filter((m) => m.to.includes("tari@"))).toHaveLength(1);
      const co = await x.db.transaction((tx) => newCompany(tx, { name: "Late Co", field: "x", site: "x", currencies: ["NGN"] }, { name: "Zed", email: "zed@late.example", passwordHash: "x" })); at("2027-06-02"); expect(await standingOf(x.db, co.co.id)).toMatchObject({ state: "trial", until: "2027-06-08" });
      expect((await x.db.transaction((tx) => newCompany(tx, { name: "Later Co", field: "x", site: "x", currencies: ["NGN"] }, { name: "Zod", email: "zod@late.example", passwordHash: "x" }).then((n) => standingOf(tx, n.co.id)))).until).toBe("2027-06-09");
    });
    it("records a payment made by hand once, and can take it back", async () => {
      const key = randomUUID(), pay = { id: 1, months: 3, amount: PRICE * 3, currency: "NGN", how: "Bank transfer", note: "GTB 1234", key };
      expect(await owner("billing.record", pay)).toMatchObject({ until: "2027-04-02" }); await nope(() => owner("billing.record", pay), /already recorded/); expect((await bill()).until).toBe("2027-04-02");
      const { data } = (await readOwnerView(me, "billing"))!; expect(data.month.ngn).toBe(PRICE * 3); expect(data.payments[0]).toMatchObject({ note: "GTB 1234", provider: "manual" });
      expect(pack(await pages.billing.load(await x.as("tari"), {} as never))).not.toContain("GTB 1234");
      await owner("billing.undo", { id: data.payments[0].id }); expect(await bill()).toMatchObject({ state: "trial", until: "2027-01-02" }); expect((await readOwnerView(me, "billing"))!.data.month.ngn).toBe(0);
      await nope(() => owner("billing.undo", { id: data.payments[0].id }), /by hand/); await nope(() => owner("billing.record", { ...pay, amount: -5, key: randomUUID() }), /too small/);
    });
    it("never takes back a payment a provider made here, and leaves test money out of the income", async () => {
      const { row } = await paid(); await nope(() => owner("billing.undo", { id: row.id }), /by hand/); expect((await readOwnerView(me, "billing"))!.data.month.ngn).toBe(0);
    });
    it("moves the end and gives Rigvara away", async () => {
      await owner("billing.until", { id: 1, until: "2027-01-20" }); expect(await bill()).toMatchObject({ state: "trial", until: "2027-01-20" }); await nope(() => owner("billing.until", { id: 1, until: "2026-12-01" }), /already passed/);
      await paid("paystack", { auto: true }); await owner("billing.until", { id: 1, until: "2027-01-31" }); expect(await bill()).toMatchObject({ state: "paid", until: "2027-01-31" }); expect((await paid()).row).toMatchObject({ from: "2027-02-01", until: "2027-02-28" });
      expect(await owner("billing.free", { id: 1, free: true })).toBeNull(); expect(await bill()).toMatchObject({ state: "free", own: { card: null } }); expect(desk.calls.at(-1)!.path).toContain("deactivate"); await nope(() => buy(), /free of charge/);
      at("2027-06-01"); expect((await bill()).state).toBe("free"); await owner("billing.free", { id: 1, free: false }); expect(await bill()).toMatchObject({ state: "trial", until: "2027-06-08" });
    });
    it("changes the price for what is paid next, not for what is agreed", async () => {
      await paid("paystack", { auto: true }); at("2027-01-31", "09:00"); await owner("billing.plan", { ngn: 7000000, usd: null, trialDays: 14, graceDays: 7 }); await owner("billing.plan", { ngn: 8000000, usd: null, trialDays: 14, graceDays: 7 });
      expect(await readPlan(x.db)).toMatchObject({ ngn: 8000000, oldNgn: PRICE }); await nope(() => buy(), /price has just changed/);
      at("2027-02-02", "09:00"); await runBilling(); expect((await x.db.charges.one({ kind: "renewal" }))!).toMatchObject({ amount: PRICE, status: "paid" });
      at("2027-03-02", "09:00"); await runBilling(); expect((await x.db.charges.find({ kind: "renewal" }, { sort: { id: -1 } }))[0]).toMatchObject({ amount: 8000000, status: "paid" });
      await nope(() => owner("billing.plan", { ngn: 0, usd: null, trialDays: 14, graceDays: 7 }), /too small/);
    });
    it("warns about a test key and about nobody being able to pay", async () => {
      const needs = async () => (await readOwnerView(me, "overview"))!.data.needs.map((n) => n.title); expect((await needs()).join()).toContain("test key");
      process.env.PAYSTACK_SECRET_KEY = ""; process.env.STRIPE_SECRET_KEY = ""; expect((await needs()).join()).toContain("cannot pay online"); at("2027-01-05"); expect((await needs()).join()).toContain("Marlin Ridge Energy has not paid");
    });
    it("keeps the payments and forgets the card when a company is deleted", async () => {
      const { row } = await paid("paystack", { auto: true }); await owner("company.pause", { id: 1 }); await owner("company.delete", { id: 1, name: "Marlin Ridge Energy" });
      expect(await x.db.charges.one({ id: row.id })).toMatchObject({ company: "Marlin Ridge Energy", status: "paid" }); expect(await x.db.billing.one({ id: 1 })).toBeNull(); expect(desk.calls.at(-1)!.path).toContain("deactivate"); expect((await readPlan(x.db)).startedOn).not.toBeNull();
    });
  });
});
