import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { today } from "@/lib/clock";
import { addDays } from "@/lib/dates";
import { listActivity, MOST } from "@/data/activity-list";
import { Activity } from "./view";

export const metadata: Metadata = { title: "Activity log" };
const day = (d: string | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null);
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const s = await requireSession();
  const q = await searchParams, on = today();
  const days = ["1", "7", "30"].includes(q.days ?? "") ? q.days! : day(q.from) ? "pick" : "30";
  const to = (days === "pick" && day(q.to)) || on, from = days === "pick" ? day(q.from)! : addDays(on, days === "1" ? 0 : -Number(days));
  const rows = await listActivity(s, from, to);
  return <Activity days={days} from={from} to={to} full={rows.length >= MOST} rows={rows.map(({ id, at, who, whoSub, title, sub, before, after, kind, area, tone }) => ({ id, at: at.toISOString(), who, whoSub, title, sub, before, after, kind, area, tone }))} />;
}
