import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { searchIndex } from "@/data/search";
import { searchEntries, type SearchIn } from "@/lib/search";

export const GET = (req: Request) => withSession(req, async (s) => {
  const q = new URL(req.url).searchParams;
  const where = (["name", "serial", "waybill"].includes(q.get("in") ?? "") ? q.get("in") : "all") as SearchIn;
  return NextResponse.json({ results: searchEntries(await searchIndex(s), (q.get("q") ?? "").slice(0, 200), where) });
});
