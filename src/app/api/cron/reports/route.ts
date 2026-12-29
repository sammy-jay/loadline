import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { sendReminders, sendReports } from "@/data/due";

export const maxDuration = 300;
/** Call this every 15 minutes with "Authorization: Bearer <CRON_SECRET>". It is off until CRON_SECRET is set. */
export async function GET(req: Request) {
  const want = Buffer.from(`Bearer ${process.env.CRON_SECRET ?? ""}`), got = Buffer.from(req.headers.get("authorization") ?? "");
  if (!process.env.CRON_SECRET || got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  const reports = await sendReports(), reminders = await sendReminders();
  return NextResponse.json({ reports, reminders });
}
