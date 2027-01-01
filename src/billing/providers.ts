import { APP_NAME } from "@/lib/app";
import type { Row } from "@/db";
import type { Card, Provider } from "@/db/schema";
import { appUrl } from "@/lib/mail";
import { keyOf } from "./keys";

/*
 * Paystack and Stripe, reduced to what the app needs: open a payment page, ask how a payment stands, and charge a saved card.
 * People always type their card on the provider's own page. What a payment is worth is only ever learned by asking here.
 */
type Charge = Row<"charges">;
export type Found =
  | { state: "paid"; amount: number; currency: string; live: boolean; reference: string; paymentId: string; at: Date | null; how: string; card: Card | null }
  /** Nothing final yet. */
  | { state: "open" }
  /** Turned down for good. */
  | { state: "failed"; why: string }
  /** The provider has never heard of it. */
  | { state: "missing" };
type Page = { url: string; pageId: string | null };
type Go = { back: string; cancel: string; customer: string | null };
export type Desk = { open(c: Charge, go: Go): Promise<Page>; look(c: Charge): Promise<Found>; charge(c: Charge, card: Card): Promise<Found>; forget(card: Card): Promise<void> };

/** The provider did not answer, or not in a way that says anything about the payment. */
export class Away extends Error {}
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const HOME: Record<Provider, string> = { paystack: "https://api.paystack.co", stripe: "https://api.stripe.com" };
/** For trying things out against a stand-in. It can only ever be on this same computer. */
const home = (p: Provider) => { const own = process.env[`${p.toUpperCase()}_API`]; return own && /^http:\/\/127\.0\.0\.1:\d+$/.test(own) ? own : HOME[p]; };
async function call(p: Provider, method: "GET" | "POST", path: string, body?: string, headers: Record<string, string> = {}): Promise<{ status: number; json: Json }> {
  const k = keyOf(p);
  if (!k) throw new Away(`${p} is not connected`);
  const r = await fetch(home(p) + path, { method, body, headers: { authorization: `Bearer ${k.key}`, ...headers }, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20000) }).catch((e) => { throw new Away(`${p} did not answer: ${(e as Error).message}`); });
  const json = (await r.json().catch(() => null)) as Json | null;
  if (!json || r.status >= 500 || r.status === 429 || r.status === 401 || r.status === 403) throw new Away(`${p} answered ${r.status}${json?.message || json?.error?.message ? `: ${json.message ?? json.error.message}` : ""}`);
  return { status: r.status, json };
}
const upper = (s: unknown) => { const t = String(s ?? "").trim().replaceAll("_", " "); return t && t[0].toUpperCase() + t.slice(1); };
const cardName = (brand: unknown, last4: unknown) => `${upper(brand) || "Card"} ending ${String(last4)}`;
const words = (x: Json) => String(x.message ?? "The payment page could not be opened").slice(0, 200);

const paystack: Desk = {
  async open(c, go) {
    const { json } = await call("paystack", "POST", "/transaction/initialize", JSON.stringify({
      email: c.email, amount: c.amount, currency: c.currency, reference: c.reference, callback_url: go.back,
      // Only a card can be charged again next month.
      ...(c.auto ? { channels: ["card"] } : {}),
      metadata: { cancel_action: go.cancel, custom_fields: [{ display_name: "Company", variable_name: "company", value: c.company }] },
    }), { "content-type": "application/json" });
    const url = json.data?.authorization_url;
    if (!json.status || typeof url !== "string") throw new Away(words(json));
    return { url, pageId: json.data.access_code ?? null };
  },
  async look(c) {
    const { status, json } = await call("paystack", "GET", `/transaction/verify/${encodeURIComponent(c.reference)}`), d = json.data as Json | undefined;
    if (!json.status || !d) { if (status === 404 || /not found/i.test(String(json.message))) return { state: "missing" }; throw new Away(words(json)); }
    if (d.status === "success") {
      const a = (d.authorization ?? {}) as Json, isCard = d.channel === "card" && a.last4, how = isCard ? cardName(a.brand ?? a.card_type, a.last4) : upper(d.channel) || "Paystack";
      return {
        state: "paid", amount: Number(d.amount), currency: String(d.currency), live: d.domain === "live", reference: String(d.reference), paymentId: String(d.id), at: d.paid_at ? new Date(d.paid_at) : null, how,
        card: isCard && a.reusable === true && a.authorization_code ? { provider: "paystack", live: d.domain === "live", code: String(a.authorization_code), customer: d.customer?.customer_code ?? null, email: String(d.customer?.email ?? c.email), name: how } : null,
      };
    }
    // On its page people can try again after a failed try. A saved card has only one.
    if (c.kind === "renewal" && ["failed", "abandoned", "reversed"].includes(d.status)) return { state: "failed", why: String(d.gateway_response || d.message || "The bank turned it down").slice(0, 200) };
    return { state: "open" };
  },
  async charge(c, card) {
    // The same reference is never charged twice, so this is safe to send again.
    await call("paystack", "POST", "/transaction/charge_authorization", JSON.stringify({ email: card.email, amount: c.amount, currency: c.currency, authorization_code: card.code, reference: c.reference, metadata: { company: c.company } }), { "content-type": "application/json" });
    return paystack.look(c);
  },
  async forget(card) { await call("paystack", "POST", "/customer/authorization/deactivate", JSON.stringify({ authorization_code: card.code }), { "content-type": "application/json" }); },
};

/** Stripe reads forms, with lists and objects written as names like a[0][b]. */
function form(x: Json, under = ""): [string, string][] {
  return Object.entries(x).flatMap(([k, v]): [string, string][] => { const name = under ? `${under}[${k}]` : k; return v === undefined || v === null ? [] : typeof v === "object" ? form(v, name) : [[name, String(v)]]; });
}
const STRIPE_VERSION = "2026-12-16.endive";
const stripeCall = (method: "GET" | "POST", path: string, body?: Json, once?: string) => call("stripe", method, path + (method === "GET" && body ? `?${new URLSearchParams(form(body))}` : ""), method === "POST" ? new URLSearchParams(form(body ?? {})).toString() : undefined, { "stripe-version": STRIPE_VERSION, ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}), ...(once ? { "idempotency-key": once } : {}) });
function paidOnStripe(c: Charge, pi: Json, reference: string): Found {
  const m = (pi.payment_method && typeof pi.payment_method === "object" ? pi.payment_method : {}) as Json, how = m.card?.last4 ? cardName(m.card.brand, m.card.last4) : upper(m.type) || "Stripe", customer = typeof pi.customer === "string" ? pi.customer : (pi.customer?.id ?? null);
  return {
    state: "paid", amount: Number(pi.amount_received ?? pi.amount), currency: String(pi.currency).toUpperCase(), live: pi.livemode === true, reference, paymentId: String(pi.id), at: null, how,
    card: m.card?.last4 && m.id && customer ? { provider: "stripe", live: pi.livemode === true, code: String(m.id), customer, email: c.email, name: how } : null,
  };
}
const stripe: Desk = {
  async open(c, go) {
    const { json } = await stripeCall("POST", "/v1/checkout/sessions", {
      mode: "payment", client_reference_id: c.reference, metadata: { reference: c.reference }, success_url: go.back, cancel_url: go.cancel,
      ...(go.customer ? { customer: go.customer } : { customer_email: c.email, customer_creation: "always" }),
      line_items: { 0: { quantity: 1, price_data: { currency: c.currency.toLowerCase(), unit_amount: c.amount, product_data: { name: `${APP_NAME} for ${c.company}, ${c.months === 1 ? "1 month" : `${c.months} months`}` } } } },
      payment_intent_data: { metadata: { reference: c.reference }, ...(c.auto ? { setup_future_usage: "off_session" } : {}) },
    }, c.reference);
    if (typeof json.url !== "string") throw new Away(words(json.error ?? json));
    return { url: json.url, pageId: json.id };
  },
  async look(c) {
    if (c.kind === "checkout") {
      if (!c.pageId) return { state: "missing" };
      const { status, json } = await stripeCall("GET", `/v1/checkout/sessions/${encodeURIComponent(c.pageId)}`, { expand: { 0: "payment_intent.payment_method" } });
      if (status === 404) return { state: "missing" };
      if (json.error) throw new Away(words(json.error));
      if (json.payment_status === "paid" && json.payment_intent && typeof json.payment_intent === "object") return paidOnStripe(c, json.payment_intent, String(json.client_reference_id));
      return json.status === "expired" ? { state: "failed", why: "The payment page was not finished" } : { state: "open" };
    }
    // A renewal has no page. If the answer to it was lost, it is found among this customer's payments.
    let pi: Json | undefined;
    if (c.paymentId) { const { json } = await stripeCall("GET", `/v1/payment_intents/${encodeURIComponent(c.paymentId)}`, { expand: { 0: "payment_method" } }); if (json.error) throw new Away(words(json.error)); pi = json; }
    else if (c.customer) { const { json } = await stripeCall("GET", "/v1/payment_intents", { customer: c.customer, limit: 20, expand: { 0: "data.payment_method" } }); if (json.error) throw new Away(words(json.error)); pi = (json.data as Json[] | undefined)?.find((x) => x.metadata?.reference === c.reference); }
    if (!pi) return { state: "missing" };
    if (pi.status === "succeeded") return paidOnStripe(c, pi, String(pi.metadata?.reference));
    return pi.status === "processing" ? { state: "open" } : { state: "failed", why: stripeWhy(pi.last_payment_error) };
  },
  async charge(c, card) {
    const { status, json } = await stripeCall("POST", "/v1/payment_intents", { amount: c.amount, currency: c.currency.toLowerCase(), customer: card.customer, payment_method: card.code, off_session: true, confirm: true, automatic_payment_methods: { enabled: true }, return_url: `${appUrl()}/billing`, description: `${APP_NAME} for ${c.company}`, metadata: { reference: c.reference }, expand: { 0: "payment_method" } }, c.reference);
    // Still busy with the same request, or not sure: that says nothing about the card.
    if (status === 409 || json.error?.type === "idempotency_error") throw new Away(words(json.error ?? json));
    if (json.error) return { state: "failed", why: stripeWhy(json.error) };
    if (json.status === "succeeded") return paidOnStripe(c, json, String(json.metadata?.reference));
    return json.status === "processing" ? { state: "open" } : { state: "failed", why: stripeWhy(json.last_payment_error) };
  },
  async forget(card) { await stripeCall("POST", `/v1/payment_methods/${encodeURIComponent(card.code)}/detach`); },
};
const stripeWhy = (e: Json | null | undefined) => (e?.code === "authentication_required" ? "The bank wants you to approve this payment yourself" : String(e?.message ?? "The bank turned it down").slice(0, 200));

export const desks: Record<Provider, Desk> = { paystack, stripe };
export const providerOf = (c: Pick<Charge, "provider">) => (c.provider === "manual" ? null : c.provider);

