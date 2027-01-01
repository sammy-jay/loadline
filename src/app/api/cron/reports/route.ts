import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { beat } from "@/lib/heart";

export const maxDuration = 300;
/** Only needed where the server sleeps between requests. Call it every few minutes with "Authorization: Bearer <CRON_SECRET>". It is off until CRON_SECRET is set. */
export async function GET(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  // The health check and the owner's pages read from this when the work was last done.
  await (await getDb()).jobs.put({ id: "beat" }, { until: new Date(Date.now() + 50000) });
  return NextResponse.json(await beat());
}
