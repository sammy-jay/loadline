import { createHmac } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

/*
 * Stands in for Paystack and Stripe on this computer, as far as Loadline talks to them. It keeps payments the way they do,
 * so a payment that was sent twice or an answer that got lost behaves like the real thing.
 */
type Pay = { p: "paystack" | "stripe"; id: string; reference: string; amount: number; currency: string; status: "open" | "paid" | "failed"; channel: string; live: boolean; save: boolean; customer: string; email: string; back: string; cancel: string; why?: string };
export async function startDesk(port = 0) {
  const pays = new Map<string, Pay>(), calls: { path: string; method: string; auth: string; body: Record<string, any> }[] = [], keys = new Map<string, string>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  /** What happens to the next charge of a saved card. lost: it goes through, but the answer never arrives. */
  const next: { card: "ok" | "declined" | "lost" | "down" } = { card: "ok" };
  let n = 0;
  const read = async (q: IncomingMessage) => { let s = ""; for await (const x of q) s += x; return s; };
  const unform = (s: string) => Object.fromEntries(new URLSearchParams(s));
  const verify = (x: Pay) => ({ status: true, data: { id: x.id, status: x.status === "paid" ? "success" : x.status === "failed" ? "failed" : "abandoned", reference: x.reference, amount: x.amount, currency: x.currency, domain: x.live ? "live" : "test", channel: x.channel, gateway_response: x.why ?? "Successful", paid_at: null, customer: { email: x.email, customer_code: x.customer }, authorization: x.channel === "card" ? { authorization_code: `AUTH_${x.customer}`, last4: "4081", brand: "visa", reusable: true } : {} } });
  const intent = (x: Pay) => ({ id: x.id, object: "payment_intent", status: x.status === "paid" ? "succeeded" : "requires_payment_method", amount: x.amount, amount_received: x.status === "paid" ? x.amount : 0, currency: x.currency.toLowerCase(), livemode: x.live, customer: x.customer, metadata: { reference: x.reference }, payment_method: { id: `pm_${x.customer}`, type: "card", card: { brand: "visa", last4: "4242" } }, last_payment_error: x.status === "failed" ? { code: "card_declined", message: x.why } : null });
  const session = (x: Pay) => ({ id: `cs_${x.id}`, url: `${home}/pay/${x.reference}`, client_reference_id: x.reference, status: x.status === "paid" ? "complete" : "open", payment_status: x.status === "paid" ? "paid" : "unpaid", payment_intent: x.status === "paid" ? intent(x) : null });
  const saved = (p: Pay["p"], b: { reference: string; amount: number; currency: string; customer: string; email: string }) => {
    const was = pays.get(b.reference); if (was) return was;
    const x: Pay = { p, id: `pi_${++n}`, ...b, status: next.card === "declined" ? "failed" : "paid", why: next.card === "declined" ? "Insufficient funds" : undefined, channel: "card", live: false, save: true, back: "", cancel: "" };
    pays.set(b.reference, x); return x;
  };
  const server = createServer(async (q, r) => {
    const url = new URL(q.url!, "http://x"), raw = await read(q), json = q.headers["content-type"]?.includes("json"), body = raw ? (json ? JSON.parse(raw) : unform(raw)) : {}, path = url.pathname;
    const send = (status: number, x: unknown, type = "application/json") => { r.writeHead(status, { "content-type": type }); r.end(typeof x === "string" ? x : JSON.stringify(x)); };
    if (path.startsWith("/pay/")) {
      const x = pays.get(path.slice(5)); if (!x) return send(404, "No such payment", "text/plain");
      if (q.method === "POST") { x.status = "paid"; r.writeHead(303, { location: x.back }); return r.end(); }
      return send(200, `<!doctype html><meta name=viewport content="width=device-width"><title>Stand-in for ${x.p}</title><body style="font:16px sans-serif;padding:40px"><h1>Stand-in for ${x.p}</h1><p id=sum>${x.amount / 100} ${x.currency}</p><form method=post><button>Pay</button></form><a href="${x.cancel}">Cancel</a>`, "text/html");
    }
    calls.push({ path: path + url.search, method: q.method!, auth: q.headers.authorization ?? "", body });
    if (next.card === "down") return send(503, { message: "Down" });
    if (path === "/transaction/initialize") { pays.set(body.reference, { p: "paystack", id: String(++n), reference: body.reference, amount: body.amount, currency: body.currency, status: "open", channel: body.channels?.[0] ?? "bank_transfer", live: false, save: !!body.channels, customer: "CUS_1", email: body.email, back: `${body.callback_url}&trxref=${body.reference}&reference=${body.reference}`, cancel: body.metadata.cancel_action }); return send(200, { status: true, data: { authorization_url: `${home}/pay/${body.reference}`, access_code: "ac" } }); }
    if (path.startsWith("/transaction/verify/")) { const x = pays.get(decodeURIComponent(path.split("/").pop()!)); return x ? send(200, verify(x)) : send(404, { status: false, message: "Transaction reference not found" }); }
    if (path === "/transaction/charge_authorization") { const x = saved("paystack", { reference: body.reference, amount: body.amount, currency: body.currency, customer: "CUS_1", email: body.email }); return next.card === "lost" ? q.socket.destroy() : send(200, verify(x)); }
    if (path === "/customer/authorization/deactivate") return send(200, { status: true });
    if (path === "/v1/checkout/sessions" && q.method === "POST") {
      const key = String(q.headers["idempotency-key"]), had = keys.get(key), ref = had ?? body.client_reference_id; keys.set(key, ref);
      if (!had) pays.set(ref, { p: "stripe", id: `pi_${++n}`, reference: ref, amount: +body["line_items[0][price_data][unit_amount]"], currency: body["line_items[0][price_data][currency]"].toUpperCase(), status: "open", channel: "card", live: false, save: !!body["payment_intent_data[setup_future_usage]"], customer: body.customer ?? "cus_1", email: body.customer_email, back: body.success_url, cancel: body.cancel_url });
      return send(200, session(pays.get(ref)!));
    }
    if (path.startsWith("/v1/checkout/sessions/")) { const x = [...pays.values()].find((x) => `cs_${x.id}` === path.split("/").pop()); return x ? send(200, session(x)) : send(404, { error: { message: "No such session" } }); }
    if (path === "/v1/payment_intents" && q.method === "POST") {
      const x = saved("stripe", { reference: body["metadata[reference]"], amount: +body.amount, currency: body.currency.toUpperCase(), customer: body.customer, email: "" });
      return next.card === "lost" ? q.socket.destroy() : x.status === "failed" ? send(402, { error: { type: "card_error", code: "card_declined", message: x.why, payment_intent: intent(x) } }) : send(200, intent(x));
    }
    if (path === "/v1/payment_intents") return send(200, { data: [...pays.values()].filter((x) => x.p === "stripe" && x.customer === url.searchParams.get("customer")).map(intent) });
    if (/^\/v1\/payment_methods\/.+\/detach$/.test(path)) return send(200, {});
    send(404, { message: "Not found" });
  });
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  const home = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { home, pays, calls, next, stop: () => new Promise<void>((ok) => { server.closeAllConnections(); server.close(() => ok()); }) };
}
/** Signs a message the way each provider does. */
export const signOld = (body: string, key: string) => ({ "x-paystack-signature": createHmac("sha512", key).update(body).digest("hex") });
export const signNew = (body: string, secret: string, t = Math.floor(Date.now() / 1000)) => ({ "paystack-signature": `t=${t},v1=whk_1:${createHmac("sha512", secret).update(`${t}.${body}`).digest("hex")}` });
export const signStripe = (body: string, secret: string, t = Math.floor(Date.now() / 1000)) => ({ "stripe-signature": `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}` });
