import { and, eq, inArray, lte } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import type { Role } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { now } from "@/lib/clock";
import { addDays, addMonths, local, monthStart } from "@/lib/dates";
import { appUrl, sendMail } from "@/lib/mail";
import { reportPdf } from "@/lib/pdf";
import { reportXlsx } from "@/lib/xlsx";
import { REPORTS } from "@/lib/reports";
import { nextRun } from "@/lib/schedule";
import { remind } from "@/actions/money";
import { buildReport, periodText } from "./report";
import { getContractors } from "./tables";

/** Monthly reports cover the month that has ended. The others cover the last seven days. */
export function covers(every: "monday" | "day" | "month", on: string) {
  return every === "month" ? { from: addMonths(monthStart(on), -1), to: addDays(monthStart(on), -1) } : { from: addDays(on, -6), to: on };
}

/** Sends every report whose time has come. Each person gets what their role may see. */
export async function sendReports() {
  const db = await getDb(), at = now();
  const due = await db.select().from(t.reportSchedules).where(lte(t.reportSchedules.nextAt, at));
  let sent = 0;
  for (const x of due) {
    // Taking the turn first means two callers never send the same report twice.
    const [mine] = await db.update(t.reportSchedules).set({ nextAt: nextRun(x.every, x.time, at) })
      .where(and(eq(t.reportSchedules.id, x.id), eq(t.reportSchedules.nextAt, x.nextAt))).returning();
    if (!mine) continue;
    try {
      const [company] = await db.select().from(t.companies).where(eq(t.companies.id, x.companyId));
      const sites = await db.select().from(t.sites).where(eq(t.sites.companyId, x.companyId)).orderBy(t.sites.id);
      const people = await db.select().from(t.users).where(and(eq(t.users.companyId, x.companyId), inArray(t.users.email, x.recipients)));
      // An address outside the team gets the copy without money.
      const roleOf = (email: string): Role | null => { const p = people.find((u) => u.email === email); return p ? (p.status === "active" ? p.role : null) : "Field"; };
      const span = covers(x.every, local(x.nextAt).date);
      const copies = new Map<Role, { filename: string; content: Buffer }[]>();
      for (const email of x.recipients) {
        const role = roleOf(email);
        if (!role || (role === "Field" && x.report === "statement") || (role === "Finance" && x.report === "backload")) continue;
        if (!copies.has(role)) {
          const s: Session = { company, sites, user: { id: 0, name: "Loadline", email: "", role, siteId: null, readAlerts: [] } };
          const r = await buildReport(s, { report: x.report, ...span, siteId: null, showIn: "USD", parts: REPORTS[x.report].parts, contractorId: null });
          const name = `${r.title}, ${r.period}`;
          copies.set(role, await Promise.all(x.formats.map(async (f) => ({ filename: `${name}.${f === "PDF" ? "pdf" : "xlsx"}`, content: Buffer.from(f === "PDF" ? await reportPdf(r) : await reportXlsx(r)) }))));
        }
        await sendMail(db, {
          companyId: x.companyId, to: email, subject: `${REPORTS[x.report].title}, ${periodText(span.from, span.to)}`,
          body: `The report for ${company.name} is attached.\n\nChange who gets it, or stop it, at ${appUrl()}/reports\n\nLoadline`, attachments: copies.get(role),
        });
        sent++;
      }
      await db.insert(t.reportRuns).values({ companyId: x.companyId, report: x.report, at, by: "Loadline" });
    } catch (e) { console.error(`Scheduled report ${x.id} failed`, e); }
  }
  return sent;
}

/** Late invoices are raised with finance the day after they fall due, then once a week. */
export async function sendReminders() {
  const db = await getDb(), at = now(), on = local(at).date;
  let sent = 0;
  for (const { id: companyId } of await db.select({ id: t.companies.id }).from(t.companies)) {
    for (const con of await getContractors(companyId)) for (const inv of con.invoices) {
      if (inv.balance <= 0 || inv.dueOn >= on || (inv.remindedOn && addDays(inv.remindedOn, 7) > on)) continue;
      const mails: Omit<Parameters<typeof sendMail>[1], "companyId">[] = [];
      try { await db.transaction((tx) => remind({ tx, companyId, mail: (m) => void mails.push(m) }, inv, con, on)); } catch { continue; }
      for (const m of mails) await sendMail(db, { companyId, ...m });
      sent++;
    }
  }
  return sent;
}
