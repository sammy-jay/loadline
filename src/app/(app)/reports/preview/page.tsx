import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { buildReport, readOptions } from "@/data/report";
import { can } from "@/lib/roles";
import { REPORTS } from "@/lib/reports";
import { today } from "@/lib/clock";
import { addMonths } from "@/lib/dates";
import { Preview } from "./view";

type P = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const reader = async (p: P["searchParams"]) => { const q = await p; return (k: string) => (typeof q[k] === "string" ? (q[k] as string) : null); };
export const metadata: Metadata = { title: "Report" };
export default async function Page({ searchParams }: P) {
  const s = await requireSession(), get = await reader(searchParams), o = readOptions(s, get), r = await buildReport(s, o), on = today();
  const hidden = [...(can(s.user.role, "Service charges", "View") ? [] : ["contractors"]), ...(can(s.user.role, "Backload", "View") ? [] : ["backload"])];
  const months = Array.from({ length: 6 }, (_, n) => addMonths(on, -n));
  return <Preview r={r} o={o} hidden={hidden} months={months} title={o.report === "monthly" && r.title === REPORTS.monthly.title ? "Monthly operations report" : r.title} />;
}
