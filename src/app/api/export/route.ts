import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { companyExport, mayExport } from "@/data/export";
import { allow } from "@/lib/limits";
import { noted } from "@/data/noted";
import { fileHeaders } from "@/lib/download";
import { today } from "@/lib/clock";

/** Everything a company put in, in one ZIP. It also works for a company that stopped paying: the records are theirs. */
export const GET = (req: Request) => withSession(req, async (s) => {
  mayExport(s);
  const db = await getDb();
  await allow(db, `export:${s.company.id}`, 6, 60);
  const data = await companyExport(db, s);
  await noted(s, { title: "All data downloaded", sub: "Settings", before: null, after: "One ZIP with every record and file", kind: "added", area: "Settings", entity: "settings" });
  return new Response(data as BodyInit, { headers: fileHeaders(`${s.company.name}, ${today()}.zip`, "application/zip") });
});
