import { refunded, settle } from "@/billing/bills";
import { hook } from "@/billing/hook";
import { fromStripe } from "@/billing/keys";
import { tellOwners } from "@/lib/owner-room";

export const POST = (req: Request) => hook(req, fromStripe, async (db, { type, data }) => {
  const x = data?.object ?? {};
  if (typeof type !== "string") return;
  if (type.startsWith("checkout.session.") || type === "payment_intent.succeeded") {
    const reference = x.client_reference_id ?? x.metadata?.reference, c = typeof reference === "string" ? await db.charges.one({ reference, provider: "stripe" }) : null;
    if (c) await settle(db, c.id);
  }
  if (type === "charge.refunded" || type === "charge.dispute.created") {
    const c = typeof x.payment_intent === "string" ? await db.charges.one({ paymentId: x.payment_intent, provider: "stripe" }) : null;
    if (!c) return;
    if (type === "charge.refunded") await refunded(db, c, { total: Number(x.amount_refunded) || 0 });
    else { await db.charges.set({ id: c.id }, { disputed: true }); await tellOwners(db); }
  }
});
