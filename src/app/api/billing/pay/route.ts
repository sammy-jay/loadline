import { APP_NAME } from "@/lib/app";
import { NextResponse } from "next/server";
import { Refuse, z } from "@/actions/engine";
import { startPayment } from "@/billing/bills";
import { withSession } from "@/lib/http";
import { can } from "@/lib/roles";

const input = z.object({ provider: z.enum(["paystack", "stripe"]), months: z.number().int(), auto: z.boolean(), amount: z.number().int() });
/** Gives back the address of the provider's own payment page. */
export const POST = (req: Request) => withSession(req, async (s) => {
  if (!can(s.user.role, "Billing", "Full")) throw new Refuse(`Only a super admin or finance can pay for ${APP_NAME}`, 403);
  const i = input.safeParse(await req.json().catch(() => null));
  if (!i.success) throw new Refuse("This request is not complete");
  return NextResponse.json(await startPayment(s, i.data));
});
