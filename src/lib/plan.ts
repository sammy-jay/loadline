import type { Billing, Currency, PlanRow, Provider } from "@/db/schema";
import { dMonthYear, addDays, addMonths, dayNumber, daysBetween, monthStart } from "./dates";

/* The rules about what Loadline costs and until when a company may use it. No database here, so pages can use them too. */
export type PayState = "off" | "free" | "trial" | "paid" | "due" | "locked";
export type Standing = {
  /** off: nobody pays yet. due: it has ended, but work goes on for a few days. locked: everything can be read, nothing changed. */
  state: PayState;
  /** The last day that is free or paid for. */
  until: string | null;
  /** The first day without changes, unless someone pays. */
  lockOn: string | null;
};
type Terms = Pick<PlanRow, "startedOn" | "trialDays" | "graceDays">;
type Own = Pick<Billing, "trialEndsOn" | "paidUntil" | "free"> | null;
const later = (a: string | null, b: string | null) => (!a || (b && b > a) ? b : a);

export function standing(plan: Terms, b: Own, on: string): Standing {
  if (!plan.startedOn) return { state: "off", until: null, lockOn: null };
  if (b?.free) return { state: "free", until: null, lockOn: null };
  const until = later(b?.trialEndsOn ?? null, b?.paidUntil ?? null) ?? addDays(plan.startedOn, plan.trialDays), lockOn = addDays(until, plan.graceDays + 1);
  return { state: on <= until ? (b?.paidUntil && b.paidUntil >= on ? "paid" : "trial") : on < lockOn ? "due" : "locked", until, lockOn };
}

/** The same day in a later month, or that month's last day: a month from 31 January starts again on 28 February, and then on 31 March. */
export function monthsOn(start: string, months: number, day = dayNumber(start)) {
  const first = addMonths(monthStart(start), months), last = daysBetween(first, addMonths(first, 1));
  return addDays(first, Math.min(day, last) - 1);
}
/** What a payment buys. It joins on to what is already paid for, so paying early never loses a day. After being locked, it starts today. */
export function nextPeriod(plan: Terms, b: (NonNullable<Own> & Pick<Billing, "day">) | null, on: string, months: number) {
  const now = standing(plan, b, on), joins = now.until !== null && now.state !== "locked", from = joins ? addDays(now.until!, 1) : on;
  const day = joins && b?.paidUntil === now.until && b.day ? b.day : dayNumber(from);
  return { from, until: addDays(monthsOn(from, months, day), -1), day };
}

export const MONTHS = [1, 3, 6, 12];
/** Days a renewal keeps the old price after a change. */
export const NOTICE = 7;
type Price = Pick<PlanRow, "ngn" | "usd" | "oldNgn" | "oldUsd" | "changedOn">;
/** Paystack takes naira. Stripe takes dollars when there is a dollar price, and naira otherwise. */
export const currencyOf = (plan: Pick<PlanRow, "usd">, p: Provider): Currency => (p === "stripe" && plan.usd ? "USD" : "NGN");
/** The price of one month. Renewals keep the lower price for a week after a change. */
export function priceOf(plan: Price, p: Provider, renewalOn?: string) {
  const currency = currencyOf(plan, p), now = currency === "USD" ? plan.usd! : plan.ngn, old = currency === "USD" ? plan.oldUsd : plan.oldNgn;
  return { currency, amount: renewalOn && plan.changedOn && old && renewalOn < addDays(plan.changedOn, NOTICE) ? Math.min(now, old) : now };
}
export const PROVIDERS: Record<Provider, { name: string; takes: string }> = {
  paystack: { name: "Paystack", takes: "Naira card, bank transfer or USSD" },
  stripe: { name: "Stripe", takes: "Cards from outside Nigeria" },
};
export const stateWords: Record<PayState, string> = { off: "Not charged yet", free: "Free of charge", trial: "Free days", paid: "Paid", due: "Payment due", locked: "Read-only" };
export const standingWords = (s: Standing) => (s.until ? `${stateWords[s.state]}, until ${dMonthYear(s.until)}` : stateWords[s.state]);
