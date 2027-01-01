import { APP_NAME } from "@/lib/app";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { fileHeaders, PDF } from "@/lib/download";
import { withSession } from "@/lib/http";
import { receiptPdf } from "@/lib/pdf";
import { can } from "@/lib/roles";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  const id = Number((await params).id), c = Number.isInteger(id) && can(s.user.role, "Billing", "View") ? await (await getDb()).charges.one({ id, companyId: s.company.id, status: { $in: ["paid", "refunded"] } }) : null;
  if (!c) return NextResponse.json({ error: "This receipt was not found" }, { status: 404 });
  return new Response((await receiptPdf(c)) as unknown as BodyInit, { headers: fileHeaders(`${APP_NAME} receipt ${c.id}.pdf`, PDF) });
});
