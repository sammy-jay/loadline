import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { buildReport, readOptions } from "@/data/report";
import { reportPdf } from "@/lib/pdf";
import { reportXlsx } from "@/lib/xlsx";
import { fileHeaders, PDF, XLSX } from "@/lib/download";
import { now } from "@/lib/clock";
import { touch } from "@/actions/engine";

export const GET = (req: Request) => withSession(req, async (s) => {
  const q = new URL(req.url).searchParams, excel = q.get("format") === "excel";
  const options = readOptions(s, (k) => q.get(k)), r = await buildReport(s, options);
  const body = excel ? await reportXlsx(r) : await reportPdf(r);
  await (await getDb()).transaction(async (tx) => {
    await touch(tx, s.company.id, { by: s.user.id, who: s.user.name });
    await tx.reportRuns.add({ companyId: s.company.id, report: options.report, at: now(), by: s.user.name });
  });
  return new Response(body as BodyInit, { headers: fileHeaders(`${r.title}, ${r.period}.${excel ? "xlsx" : "pdf"}`, excel ? XLSX : PDF) });
});
