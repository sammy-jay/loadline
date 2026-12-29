import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { searchIndex } from "@/data/search";
import { now } from "@/lib/clock";

/** The records kept on this computer for searching without a connection. */
export const GET = (req: Request) => withSession(req, async (s) => {
  const q = new URL(req.url).searchParams;
  const siteId = Number(q.get("site")) || undefined, days = Math.min(366, Number(q.get("days")) || 30);
  return NextResponse.json({ at: now().toISOString(), entries: await searchIndex(s, { siteId, days }) }, { headers: { "cache-control": "no-store" } });
});
