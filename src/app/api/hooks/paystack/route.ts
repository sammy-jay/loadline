import { refunded, settle } from "@/billing/bills";
import { hook } from "@/billing/hook";
import { fromPaystack } from "@/billing/keys";
import { tellOwners } from "@/lib/owner-room";

export const POST = (req: Request) => hook(req, fromPaystack, async (db, { event, data = {} }) => {
  const reference = event === "charge.success" ? data.reference : (data.transaction_reference ?? data.transaction?.reference);
  const c = typeof reference === "string" ? await db.charges.one({ reference, provider: "paystack" }) : null;
  // Other payments of the same Paystack account are none of our business.
  if (!c) return;
  if (event === "charge.success") await settle(db, c.id);
  if (event === "refund.processed") await refunded(db, c, { add: Number(data.amount) || 0, id: String(data.refund_reference ?? data.id ?? `${reference}:${data.amount}`) });
  if (event === "charge.dispute.create") { await db.charges.set({ id: c.id }, { disputed: true }); await tellOwners(db); }
});
