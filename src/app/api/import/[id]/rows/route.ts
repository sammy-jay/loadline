import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { canImport } from "@/actions/import";
import { checkedImport, getImport } from "@/data/imports";
import { plainXlsx } from "@/lib/read-sheet";
import { fileHeaders, XLSX } from "@/lib/download";

/** The rows that still need a fix, as they were in the file, with the reason at the end. */
export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  const im = await getImport(s.company.id, Number((await params).id));
  if (!im || !canImport(s.user.role, im.kind)) return NextResponse.json({ error: "This import was not found" }, { status: 404 });
  const bad = (await checkedImport(s.company.id, im)).rows.filter((r) => r.state === "fix");
  const safe = (v: string) => (/^[=+@]/.test(v) ? `'${v}` : v);
  const body = await plainXlsx(im.sheet.replace(/[*?:\\/[\]]/g, " ").slice(0, 31), [...im.columns, "Problem", "Row in the file"], bad.map((r) => [...im.rows[r.row - 2].map(safe), r.problem!.problem, r.row]));
  return new Response(body as unknown as BodyInit, { headers: fileHeaders(`${im.filename.replace(/\.\w+$/, "")}, rows to fix.xlsx`, XLSX) });
});
