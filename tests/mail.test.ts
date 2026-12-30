import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sample } from "./setup";
import { catchMail } from "./smtp";
import { sendAlerts } from "@/data/alerts";
import { sendSummaries } from "@/data/summary";
import { deliver, post } from "@/lib/mail";

let x: Awaited<ReturnType<typeof sample>>, box: Awaited<ReturnType<typeof catchMail>>, down = false;
beforeAll(async () => {
  x = await sample();
  box = await catchMail({ rcpt: (to) => (to.startsWith("nowhere") ? "550 no such person" : null), auth: () => (down ? "535 wrong password" : null) });
});
afterAll(() => box.stop());
const news = async () => { const from = (await x.db.messages.one({}, { id: -1 }))?.id ?? 0; await sendAlerts(); return x.db.messages.find({ id: { $gt: from } }, { sort: { id: 1 } }); };
const to = (list: { to: string }[]) => list.map((m) => m.to.match(/<(\w+)@/)![1]).sort();

describe("alerts", () => {
  it("tells each person once about what they may see", async () => {
    const first = await news();
    expect(to(first)).toEqual(["dayo", "ebi", "nkem", "sola", "tari"]);
    const of = (who: string) => first.find((m) => m.to.includes(`${who}@`))!.body;
    expect(of("dayo")).toMatch(/Low stock at Onne yard: Barite/); expect(of("dayo")).toMatch(/is due/);
    expect(of("ebi")).not.toMatch(/\$|₦|Onne yard/);
    expect(await news()).toEqual([]);
  });
  it("writes when stock drops below its minimum, to the people at that site", async () => {
    const s = await x.stock("Mud pump liners", "Okun Alpha");
    await x.act("sola", "stock.issue", { id: s.id, quantity: s.onHand - s.minimum + 1, to: "The rig" });
    const got = await news();
    expect(got.every((m) => m.subject === `Low stock at Okun Alpha: ${s.name}`)).toBe(true);
    expect(to(got)).toEqual(["dayo", "ebi", "tari"]);
    // Up and down again within a day is not news.
    await x.act("sola", "stock.count", { id: s.id, count: 50, was: s.minimum - 1 }); expect(await news()).toEqual([]);
    await x.act("sola", "stock.count", { id: s.id, count: 1, was: 50 }); expect(await news()).toEqual([]);
    // Running out completely is.
    await x.act("sola", "stock.issue", { id: s.id, quantity: 1, to: "The rig" });
    expect((await news())[0].subject).toBe(`Out of stock at Okun Alpha: ${s.name}`);
  });
  it("writes about a payment to the others who see money", async () => {
    const con = (await x.db.contractors.one({ currency: "USD" }))!, inv = (await x.db.invoices.find({ contractorId: con.id })).at(-1)!;
    await x.act("nkem", "payment.record", { invoiceId: inv.id, amount: 100, paidOn: "2026-12-28" });
    expect(to((await news()).filter((m) => /was paid/.test(m.subject)))).toEqual(["dayo", "tari"]);
  });
  it("follows what each person chose, and never more than the role allows", async () => {
    await x.act("dayo", "emails.save", { on: ["money"], summary: "off", at: "07:00" });
    await x.act("ebi", "emails.save", { on: ["money", "stock"], summary: "day", at: "06:00" });
    expect((await x.db.users.one({ email: "ebi@marlinridge.example" }))!.emails!.on).toEqual(["stock"]);
    const s = await x.stock("Shaker screens", "Okun Alpha");
    await x.act("sola", "stock.issue", { id: s.id, quantity: s.onHand, to: "The rig" });
    expect(to(await news())).toEqual(["ebi", "tari"]);
  });
});
it("sends the morning summary once, at the time each person picked", async () => {
  process.env.TEST_NOW = "2026-12-29T06:30:00+01:00";
  expect(await sendSummaries()).toBe(1);
  process.env.TEST_NOW = "2026-12-29T07:01:00+01:00";
  expect(await sendSummaries()).toBe(1);
  expect(await sendSummaries()).toBe(0);
  expect((await x.db.messages.one({ subject: "Tuesday: 10 things waiting, Marlin Ridge Energy" })) ?? (await x.db.messages.one({}, { id: -1 }))).toMatchObject({ to: "Tari Briggs <tari@marlinridge.example>" });
});
describe("sending", () => {
  const letter = (to: string) => ({ companyId: 1, to, subject: `For ${to}`, body: "Hello\n\nLoadline" });
  it("keeps emails without sending them while no mailbox is connected", async () => {
    expect(await post(x.db, [letter("one@b.example")])).toBe("kept");
    expect(await deliver(x.db)).toEqual({ sent: 0, failed: 0 });
  });
  it("sends what waits, tries again after trouble, and gives up on an address that does not exist", async () => {
    Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: String(box.port), SMTP_USER: "alerts@b.example", SMTP_PASS: "secret", MAIL_FROM: "Loadline <alerts@b.example>" });
    expect(await post(x.db, [letter("Two <two@b.example>"), letter("nowhere@b.example")])).toBe("waiting");
    expect(await Promise.all([deliver(x.db), deliver(x.db)]).then((r) => r.reduce((n, d) => n + d.sent, 0))).toBe(1);
    expect(box.got.map((m) => m.to)).toEqual([["two@b.example"]]);
    expect(box.got[0].text).toMatch(/text\/html/);
    expect(await x.db.messages.one({ to: "nowhere@b.example" })).toMatchObject({ status: "failed", tries: 1 });
    down = true; process.env.SMTP_PASS = "changed";
    await post(x.db, [letter("three@b.example")]); await deliver(x.db);
    const m = (await x.db.messages.one({ to: "three@b.example" }))!;
    expect(m).toMatchObject({ status: "waiting", error: "The mailbox did not accept the user name or password" });
    expect(+m.nextAt).toBeGreaterThan(Date.now());
    down = false; await x.db.messages.set({ id: m.id }, { nextAt: new Date() }); process.env.SMTP_PASS = "right again";
    expect(await deliver(x.db)).toEqual({ sent: 1, failed: 0 });
  });
});
