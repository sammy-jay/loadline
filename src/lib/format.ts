import type { Currency } from "@/db/schema";

export type ShowIn = "billed" | Currency;
const SIGN: Record<Currency, string> = { USD: "$", NGN: "₦" };

/** Whole amounts unless there are cents. */
export function money(minor: number, currency: Currency) {
  const v = minor / 100;
  const cents = Math.round(minor) % 100 !== 0;
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  return `${v < 0 ? "-" : ""}${SIGN[currency]}${s}`;
}
export function convert(minor: number, from: Currency, to: Currency, rate: number) {
  if (from === to) return minor;
  return Math.round(from === "NGN" ? minor / rate : minor * rate);
}
/** An amount as billed, or in the currency picked. */
export function show(minor: number, currency: Currency, showIn: ShowIn, rate: number) {
  return showIn === "billed" ? money(minor, currency) : money(wholeUnits(convert(minor, currency, showIn, rate)), showIn);
}
/** Converted figures are rounded to whole dollars or naira. */
const wholeUnits = (minor: number) => Math.round(minor / 100) * 100;
export function total(items: { minor: number; currency: Currency }[], to: Currency, rate: number) {
  return money(wholeUnits(items.reduce((s, i) => s + convert(i.minor, i.currency, to, rate), 0)), to);
}
/** $44,400 or ₦37.95m, for narrow places. */
export function moneyShort(minor: number, currency: Currency) {
  const v = minor / 100;
  return v >= 1e6 ? `${SIGN[currency]}${+(v / 1e6).toFixed(2)}m` : money(minor, currency);
}
export const num = (n: number, places = 0) => n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: places || (Number.isInteger(n) ? 0 : 1) });
export const signed = (n: number) => (n > 0 ? "+" : "") + num(n);
export const litres = (n: number) => `${num(Math.round(n))} L`;
export const kilo = (n: number) => `${(n / 1000).toFixed(1)}k`;
export const tonnes = (kg: number) => `${(kg / 1000).toFixed(1)} t`;
export const plural = (n: number, one: string, many = one + "s") => `${num(n)} ${n === 1 ? one : many}`;
export function fileSize(bytes: number) {
  if (!bytes) return "0 KB";
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
export const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
export const firstWord = (name: string) => name.split(" ")[0];
/** Reads a typed number such as 360,000. */
export function parseNumber(s: string) {
  const v = Number(s.replace(/[,\s₦$]/g, ""));
  return s.trim() === "" || Number.isNaN(v) ? null : v;
}
/** "Compressor ends" but "Welding sets end". */
export const does = (name: string, verb: string) => `${name} ${verb}${/[^s]s$/.test(name) ? "" : "s"}`;
