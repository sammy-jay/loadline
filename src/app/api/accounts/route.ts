import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { accountsSheet } from "@/data/export";
import { readOptions } from "@/data/report";
import { reportXlsx } from "@/lib/xlsx";
import { fileHeaders, XLSX } from "@/lib/download";
import { can } from "@/lib/roles";

/** Bills, invoices and payments for an accounting program. */
export const GET = (req: Request) => withSession(req, async (s) => {
  if (!can(s.user.role, "Service charges", "View")) return Response.json({ error: "Your role cannot see this" }, { status: 403 });
  const q = new URL(req.url).searchParams, o = readOptions(s, (k) => q.get(k)), r = await accountsSheet(await getDb(), s, o.from, o.to);
  return new Response((await reportXlsx(r)) as BodyInit, { headers: fileHeaders(`Accounts, ${r.period}.xlsx`, XLSX) });
});
