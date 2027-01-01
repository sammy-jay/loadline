import { describe, expect, it } from "vitest";
import { costUntil, gaps, hireCost, lateCost, mark, ratesNow, standbyRun, withRate, type Terms } from "@/lib/hire";

const T = "2026-12-28";
const hire = (x: Partial<Terms>): Terms => ({ startOn: "2026-12-01", endOn: "2026-12-31", returnedOn: null, dayRate: 100, ...x });

describe("the worked examples of the plan", () => {
  it.each([
    ["Crawler crane", "2026-10-01", "2026-12-20", 1450, 89, 129050, 8, 11600],
    ["Mud tanks", "2026-11-01", "2026-12-24", 380, 58, 22040, 4, 1520],
    ["Forklift", "2026-12-07", "2027-01-05", 360000, 22, 7920000, 0, 0],
  ])("%s", (_, startOn, endOn, rate, days, cost, lateDays, late) => {
    const t = hire({ startOn, endOn, dayRate: rate * 100 });
    expect(hireCost(t, T)).toMatchObject({ days, cost: cost * 100 });
    expect(lateCost(t, T)).toMatchObject({ days: lateDays, cost: late * 100 });
  });
});

describe("days", () => {
  it("counts month ends, leap days and a hire of one day", () => {
    expect(hireCost(hire({ startOn: "2026-01-31", returnedOn: "2026-03-01" }), T).days).toBe(30);
    expect(hireCost(hire({ startOn: "2028-02-28", returnedOn: "2028-03-01" }), "2028-04-01").days).toBe(3);
    expect(hireCost(hire({ startOn: T, returnedOn: T }), T)).toMatchObject({ days: 1, cost: 100 });
  });
  it("leaves out the last day when a contract says so, but not while it is still out", () => {
    expect(hireCost(hire({ countLast: false }), T).days).toBe(28);
    expect(hireCost(hire({ countLast: false, returnedOn: "2026-12-10" }), T).days).toBe(9);
    expect(hireCost(hire({ countLast: false, startOn: T, returnedOn: T }), T)).toMatchObject({ days: 0, cost: 0 });
    expect(costUntil(hire({ countLast: false }), "2026-12-10").days).toBe(9);
  });
  it("charges nothing before the start, and stops on the day it came back", () => {
    expect(hireCost(hire({ startOn: "2027-01-05" }), T)).toMatchObject({ days: 0, cost: 0 });
    expect(lateCost(hire({ startOn: "2027-01-05", endOn: "2027-01-10" }), T).days).toBe(0);
    expect(hireCost(hire({ returnedOn: "2026-12-05" }), T).days).toBe(5);
    expect(lateCost(hire({ endOn: "2026-12-03", returnedOn: "2026-12-05" }), T).days).toBe(2);
  });
  it("counts only the days asked for", () => {
    expect(hireCost(hire({}), T, "2026-12-10", "2026-12-12")).toMatchObject({ days: 3, cost: 300 });
    expect(hireCost(hire({}), T, "2026-11-10", "2026-12-02").days).toBe(2);
    expect(hireCost(hire({}), T, "2026-12-20", "2027-01-10").days).toBe(9);
  });
});

describe("rates and kinds of day", () => {
  it("keeps the old rate for the days before a change", () => {
    const t = hire({ rates: withRate(withRate([], { from: "2026-12-21", dayRate: 300, standbyRate: null }), { from: "2026-12-11", dayRate: 200, standbyRate: null }) });
    expect(hireCost(t, T).cost).toBe(10 * 100 + 10 * 200 + 8 * 300);
    expect(ratesNow(t, "2026-12-10").dayRate).toBe(100);
    expect(ratesNow(t, T).dayRate).toBe(300);
    expect(withRate(t.rates!, { from: "2026-12-21", dayRate: 5, standbyRate: null })).toHaveLength(2);
  });
  it("charges standby at its own rate and a breakdown at nothing, unless the contract says otherwise", () => {
    const marks = mark(mark([], "2026-12-05", "2026-12-09", "standby"), "2026-12-20", "2026-12-21", "breakdown");
    expect(hireCost(hire({ marks, standbyRate: 40 }), T)).toEqual({ days: 28, working: 21, standby: 5, breakdown: 2, cost: 21 * 100 + 5 * 40 });
    expect(hireCost(hire({ marks }), T).cost).toBe(26 * 100);
    expect(hireCost(hire({ marks, breakdownPct: 50 }), T).cost).toBe(26 * 100 + 2 * 50);
  });
  it("uses the standby rate of the day, also after a rate change", () => {
    const t = hire({ standbyRate: 40, marks: [{ from: "2026-12-09", to: "2026-12-12", type: "standby" }], rates: [{ from: "2026-12-11", dayRate: 200, standbyRate: 80 }] });
    expect(hireCost(t, T, "2026-12-09", "2026-12-12").cost).toBe(40 + 40 + 80 + 80);
  });
  it("lets a later mark win, and puts neighbours together", () => {
    let m = mark([], "2026-12-05", "2026-12-15", "standby");
    m = mark(m, "2026-12-08", "2026-12-09", "breakdown");
    expect(m).toEqual([{ from: "2026-12-05", to: "2026-12-07", type: "standby" }, { from: "2026-12-08", to: "2026-12-09", type: "breakdown" }, { from: "2026-12-10", to: "2026-12-15", type: "standby" }]);
    expect(mark(m, "2026-12-08", "2026-12-09", "standby")).toEqual([{ from: "2026-12-05", to: "2026-12-15", type: "standby" }]);
    expect(mark(m, "2026-12-01", "2026-12-31", "working")).toEqual([]);
  });
  it("counts how long something has stood still", () => {
    expect(standbyRun(hire({ marks: [{ from: "2026-12-20", to: "2026-12-31", type: "standby" }] }), T)).toBe(9);
    expect(standbyRun(hire({ marks: [{ from: "2026-12-20", to: "2026-12-26", type: "standby" }] }), T)).toBe(0);
  });
});

it("finds the days nobody billed", () => {
  const w = { from: "2026-12-01", to: "2026-12-28" };
  expect(gaps(w, [])).toEqual([w]);
  expect(gaps(w, [{ from: "2026-12-05", to: "2026-12-10" }, { from: "2026-11-01", to: "2026-12-02" }])).toEqual([{ from: "2026-12-03", to: "2026-12-04" }, { from: "2026-12-11", to: "2026-12-28" }]);
  expect(gaps(w, [w])).toEqual([]);
});
