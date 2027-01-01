import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { fileHeaders, PDF } from "@/lib/download";
import { invoiceFile } from "@/lib/invoice-pdf";
import { can } from "@/lib/roles";

/** An invoice or bill as a PDF. */
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  const no = () => Response.json({ error: "This invoice is not here any more" }, { status: 404 });
  const x = (await params).id, db = await getDb();
  if (!can(s.user.role, "Service charges", "View")) return Response.json({ error: "Your role cannot see invoices" }, { status: 403 });
  const inv = /^\d{1,12}$/.test(x) ? await db.invoices.one({ id: Number(x), companyId: s.company.id }) : null, con = inv && (await db.contractors.one({ id: inv.contractorId, companyId: s.company.id })), co = await db.companies.one({ id: s.company.id });
  if (!inv || !con || !co) return no();
  const f = await invoiceFile(inv, con, co);
  return new Response(f.content as BodyInit, { headers: fileHeaders(f.filename, PDF) });
});
