import { createHmac, timingSafeEqual } from "node:crypto";
import type { Provider } from "@/db/schema";

const NAMES: Record<Provider, string> = { paystack: "PAYSTACK_SECRET_KEY", stripe: "STRIPE_SECRET_KEY" };
/** The secret key of a provider, and whether it moves real money. Null while it is not filled in. */
export function keyOf(p: Provider) {
  const key = process.env[NAMES[p]]?.trim(), kind = key?.match(p === "stripe" ? /^(?:sk|rk)_(test|live)_\w+$/ : /^sk_(test|live)_\w+$/)?.[1];
  return key && kind ? { key, live: kind === "live" } : null;
}
export const connected = () => (["paystack", "stripe"] as Provider[]).filter(keyOf);
/** What an owner sees about a provider. Never any part of the key. */
export function setupOf(p: Provider) {
  const k = keyOf(p), typed = !!process.env[NAMES[p]]?.trim();
  return { provider: p, on: !!k, live: k?.live ?? false, wrong: typed && !k, setting: NAMES[p], hears: p === "stripe" ? !!process.env.STRIPE_WEBHOOK_SECRET?.trim() : true };
}

const same = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
const TOLERANCE = 300;
/** "t=…,v1=…,v1=…": when it was signed, and one or more signatures. */
function parts(header: string) {
  const all = header.split(",").map((x) => { const n = x.indexOf("="); return [x.slice(0, n).trim(), x.slice(n + 1).trim()]; });
  return { t: all.find(([k]) => k === "t")?.[1] ?? "", v1: all.filter(([k]) => k === "v1").map(([, v]) => v) };
}
const fresh = (t: string, clock: number) => /^\d+$/.test(t) && Math.abs(clock / 1000 - Number(t)) <= TOLERANCE;

/** Whether a message really came from Stripe: signed with our secret, over exactly these bytes, just now. */
export function fromStripe(body: string, headers: Headers, clock = Date.now()) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim(), { t, v1 } = parts(headers.get("stripe-signature") ?? "");
  if (!secret || !fresh(t, clock)) return false;
  const want = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return v1.some((v) => same(v, want));
}
/** The same for Paystack. It has a new signature with its own secret, and an older one made with the secret key. */
export function fromPaystack(body: string, headers: Headers, clock = Date.now()) {
  const secret = process.env.PAYSTACK_WEBHOOK_SECRET?.trim(), key = keyOf("paystack")?.key;
  if (secret) {
    const { t, v1 } = parts(headers.get("paystack-signature") ?? ""), want = createHmac("sha512", secret).update(`${t}.${body}`).digest("hex");
    return fresh(t, clock) && v1.some((v) => same(v.slice(v.lastIndexOf(":") + 1), want));
  }
  const old = headers.get("x-paystack-signature");
  return !!key && !!old && same(old, createHmac("sha512", key).update(body).digest("hex"));
}
