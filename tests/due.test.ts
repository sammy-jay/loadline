import { beforeAll, expect, it } from "vitest";
import { eq, sample, t } from "./setup";
import { covers, sendReminders, sendReports } from "@/data/due";

let x: Awaited<ReturnType<typeof sample>>;
beforeAll(async () => { x = await sample(); });
const sent = async () => x.db.select().from(t.messages);

it("covers the month that ended, or the last seven days", () => {
  expect(covers("month", "2027-01-01")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  expect(covers("monday", "2027-01-04")).toEqual({ from: "2026-12-29", to: "2027-01-04" });
});
it("sends a report once, when its time comes", async () => {
  expect(await sendReports()).toBe(0);
  process.env.DEMO_NOW = "2026-12-28T18:31:00+01:00";
  expect(await sendReports()).toBe(2);
  expect(await sendReports()).toBe(0);
  expect((await sent()).map((m) => m.to).sort()).toEqual(["ebi@marlinridge.example", "sola@marlinridge.example"]);
  const [ago] = await x.db.select().from(t.reportSchedules).where(eq(t.reportSchedules.report, "ago"));
  expect(ago.nextAt.toISOString()).toBe("2026-12-29T17:30:00.000Z");
  process.env.DEMO_NOW = "2027-01-01T07:05:00+01:00";
  await sendReports();
  expect((await sent()).filter((m) => m.subject.startsWith("Monthly operations")).length).toBe(6);
  expect((await sent()).find((m) => m.subject.startsWith("Monthly operations"))!.subject).toContain("December 2026");
});
it("reminds finance about late invoices once a week", async () => {
  process.env.DEMO_NOW = "2026-12-28T14:54:00+01:00";
  expect(await sendReminders()).toBe(0);
  process.env.DEMO_NOW = "2027-01-04T08:00:00+01:00";
  const n = await sendReminders();
  expect(n).toBeGreaterThanOrEqual(2);
  expect(await sendReminders()).toBe(0);
  expect((await sent()).some((m) => m.to.includes("nkem@") && /waiting for payment/.test(m.subject))).toBe(true);
});
