import { describe, expect, it } from "vitest";
import { agoForecast, averageUse, closest, daysOnHire, dueState, reachesMinimum, rentalState, schedule, stockBar, stockState } from "@/lib/calc";
import { parseDate, weekStart, wdm } from "@/lib/dates";
import { money, moneyShort, show } from "@/lib/format";

const T = "2026-12-28";
describe("figures from the design", () => {
  it("charges the first and last day", () => {
    expect([["2026-10-01", 89], ["2026-11-01", 58], ["2026-12-01", 28], ["2026-09-01", 119]].map(([d]) => daysOnHire(d as string, T))).toEqual([89, 58, 28, 119]);
    expect(daysOnHire("2026-10-12", "2026-11-30")).toBe(50);
  });
  it("labels rentals", () => {
    const s = (endOn: string) => rentalState({ startOn: "2026-10-01", endOn, returnedOn: null }, T, 3).label;
    expect(["2026-12-20", "2026-12-29", "2026-12-31", "2027-01-05"].map(s)).toEqual(["8 days over", "1 day left", "3 days left", "On hire"]);
  });
  it("draws the hire schedule from 1 September to 1 March", () => {
    const s = schedule([{ startOn: "2026-09-01", endOn: "2027-02-28" }], T);
    expect(s.months.map((m) => +m.left.toFixed(2))).toEqual([0, 16.57, 33.7, 50.28, 67.4, 84.53]);
    expect(+s.now.toFixed(2)).toBe(65.19);
  });
  it("labels stock and sizes its bar", () => {
    const st = (onHand: number, minimum: number, atRepair = 0) => stockState({ onHand, minimum, atRepair }).label;
    expect([st(420, 800), st(148, 120), st(162, 120), st(8, 6), st(0, 0, 3)]).toEqual(["Low", "Near", "In stock", "In stock", "At repair"]);
    expect([[420, 800], [2, 6], [14, 40], [148, 120], [8, 6], [52, 30], [6, 4], [26, 12]].map(([a, b]) => stockBar(a, b))).toEqual([22, 14, 15, 52, 56, 73, 63, 91]);
  });
  it("forecasts AGO", () => {
    const week = [8300, 8000, 7900, 8300, 7800, 8200, 8400].map((used, i) => ({ on: `2026-12-${21 + i}`, used }));
    const avg = averageUse([...week, { on: T, used: 3900 }], T);
    expect(Math.round(avg)).toBe(8129);
    const gone = (14 + 54 / 60) / 24;
    expect(agoForecast(58100, avg, T, gone, 6).map((d) => (d.litres / 1000).toFixed(1))).toEqual(["46.9", "38.8", "30.6", "22.5", "14.4", "6.2"]);
    expect(reachesMinimum(58100, avg, 40000, T, gone)).toBe("2026-12-30");
  });
  it("sorts what is due", () => {
    expect(["2026-12-12", "2026-12-30", "2027-01-04", "2027-01-08"].map((d) => dueState(1, d, T).key)).toEqual(["late", "soon", "soon", "later"]);
    expect(dueState(0, "2026-12-12", T).key).toBe("settled");
  });
  it("writes money", () => {
    expect(money(12905000, "USD")).toBe("$129,050");
    expect(show(145000, "USD", "NGN", 1500)).toBe("₦2,175,000");
    expect(moneyShort(3795000000, "NGN")).toBe("₦37.95m");
    expect(money(1050, "USD")).toBe("$10.50");
  });
});
describe("reading what people type", () => {
  it("reads dates and refuses days that do not exist", () => {
    expect(parseDate("7 December 2026")).toBe("2026-12-07");
    expect(parseDate("03/12/2026")).toBe("2026-12-03");
    expect(parseDate("03/12/2026", "mdy")).toBe("2026-03-12");
    expect(parseDate("31/11/2026")).toBeNull();
    expect(parseDate("soon")).toBeNull();
  });
  it("finds small spelling mistakes only", () => {
    expect(closest("Onne yrd", ["Onne yard", "Okun Alpha"])).toBe("Onne yard");
    expect(closest("Warehouse", ["Onne yard", "Okun Alpha"])).toBeNull();
  });
  it("knows weeks", () => { expect(weekStart(T)).toBe(T); expect(wdm("2026-12-27")).toBe("Sun 27 Dec"); });
});
