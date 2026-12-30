import { after, NextResponse } from "next/server";
import { Refuse, z } from "@/actions/engine";
import { settle } from "@/billing/bills";
import { getDb } from "@/db";
import { withSession } from "@/lib/http";
import { deliver } from "@/lib/mail";
import { can } from "@/lib/roles";

/** Someone came back from the payment page. What the address says is only a hint: the provider is asked. */
export const POST = (req: Request) => withSession(req, async (s) => {
  if (!can(s.user.role, "Loadline billing", "View")) throw new Refuse("Only a super admin or finance can see this", 403);
  const i = z.object({ reference: z.string().max(80) }).safeParse(await req.json().catch(() => null)), db = await getDb();
  const c = i.success ? await db.charges.one({ reference: i.data.reference, companyId: s.company.id }) : null;
  if (!c) throw new Refuse("This payment was not found", 404);
  const out = await settle(db, c.id).catch((e) => { console.error(`Payment ${c.reference} could not be looked up:`, (e as Error).message); return c; });
  if (out?.status === "paid" && c.status !== "paid") after(async () => void (await deliver(await getDb())));
  return NextResponse.json({ status: out?.status ?? "open", until: out?.until ?? null });
});
