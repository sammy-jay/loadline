import { NextResponse } from "next/server";
import { Refuse } from "@/actions/engine";
import { forgetCard } from "@/billing/bills";
import { withSession } from "@/lib/http";
import { can } from "@/lib/roles";

/** Stops the monthly renewal. */
export const DELETE = (req: Request) => withSession(req, async (s) => {
  if (!can(s.user.role, "Loadline billing", "Full")) throw new Refuse("Only a super admin or finance can change this", 403);
  await forgetCard(s);
  return NextResponse.json({ ok: true });
});
