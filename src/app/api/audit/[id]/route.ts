import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { auditPack } from "@/data/export";
import { buildReport } from "@/data/report";
import { noted } from "@/data/noted";
import { reportPdf } from "@/lib/pdf";
import { fileHeaders } from "@/lib/download";
import { allow } from "@/lib/limits";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";

/** Every document and log line about one contract. */
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  if (!can(s.user.role, "Service charges", "Full")) return Response.json({ error: "Your role cannot download this" }, { status: 403 });
  const id = (await params).id, db = await getDb();
  await allow(db, `audit:${s.company.id}`, 30, 60);
  const con = /^\d{1,12}$/.test(id) ? await db.contractors.one({ id: Number(id), companyId: s.company.id }) : null;
  const pack = con && (await auditPack(db, s, con.id, async (contractorId) => reportPdf(await buildReport({ ...s, side: con.side }, { report: "statement", from: today(), to: today(), siteId: null, showIn: "billed", parts: ["contractors"], contractorId }))));
  if (!con || !pack) return Response.json({ error: "This company is not here any more" }, { status: 404 });
  await noted(s, { title: `Audit pack of ${con.name} downloaded`, sub: con.contractNo, before: null, after: "Downloaded", kind: "added", area: "Contractors", entity: "contractor", entityId: con.id });
  return new Response(pack.data as BodyInit, { headers: fileHeaders(pack.name, "application/zip") });
});
