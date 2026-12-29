import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import { can } from "@/lib/roles";
import { REPORT_KEYS } from "@/lib/reports";
import { local } from "@/lib/dates";
import { Reports } from "./view";

export const metadata: Metadata = { title: "Reports" };
export default async function Page() {
  const s = await requireSession(), db = await getDb(), role = s.user.role;
  const last = await db.selectDistinctOn([t.reportRuns.report]).from(t.reportRuns).where(eq(t.reportRuns.companyId, s.company.id)).orderBy(t.reportRuns.report, desc(t.reportRuns.at), desc(t.reportRuns.id));
  const open = REPORT_KEYS.filter((k) => (k !== "statement" || can(role, "Service charges", "View")) && (k !== "backload" || can(role, "Backload", "View")));
  return <Reports list={open.map((k) => { const x = last.find((r) => r.report === k); return { key: k, last: x ? { on: local(x.at).date, by: x.by } : null }; })} />;
}
