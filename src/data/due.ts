import { APP_NAME } from "@/lib/app";
import { getDb } from "@/db";
import type { Role } from "@/db/schema";
import { now } from "@/lib/clock";
import { addDays, addMonths, local, monthStart } from "@/lib/dates";
import { appUrl, post, type Mail } from "@/lib/mail";
import { letterOf } from "@/lib/letter";
import { once } from "@/lib/once";
import { Refuse, touch } from "@/actions/engine";
import { reportPdf } from "@/lib/pdf";
import { reportXlsx } from "@/lib/xlsx";
import { reportOf } from "@/lib/reports";
import { nextRun } from "@/lib/schedule";
import { remind } from "@/actions/money";
import { buildReport, periodText } from "./report";
import { seenBy } from "./session";
import { isLocked, working } from "@/billing/state";
import { getContractors } from "./tables";

/** Monthly reports cover the month that has ended. The others cover the last seven days. */
export function covers(every: "monday" | "day" | "month", on: string) {
  return every === "month" ? { from: addMonths(monthStart(on), -1), to: addDays(monthStart(on), -1) } : { from: addDays(on, -6), to: on };
}

/** Sends every report whose time has come. Each person gets what their role may see. */
export async function sendReports() {
  const db = await getDb(), at = now();
  const due = await db.reportSchedules.find({ nextAt: { $lte: at } });
  let sent = 0;
  for (const x of due) {
    // Taking the turn first means two callers never send the same report twice.
    const mine = await db.reportSchedules.take({ id: x.id, nextAt: x.nextAt }, { nextAt: nextRun(x.every, x.time, at) });
    if (!mine) continue;
    try {
      const seen = await seenBy(db, x.companyId);
      // A paused company, or one that did not pay, skips its turn, so nothing piles up for later.
      if (!seen || seen.company.pausedAt || (await isLocked(db, x.companyId))) continue;
      const people = await db.users.find({ companyId: x.companyId, email: { $in: x.recipients } });
      // An address outside the team gets the copy without money.
      const roleOf = (email: string): Role | null => { const p = people.find((u) => u.email === email); return p ? (p.status === "active" ? p.role : null) : "Field"; };
      const span = covers(x.every, local(x.nextAt).date), copies = new Map<Role, NonNullable<Mail["attachments"]>>(), mails: Mail[] = [];
      for (const email of x.recipients) {
        const role = roleOf(email);
        if (!role || (role === "Field" && (x.report === "statement" || x.report === "money")) || (role === "Finance" && x.report === "backload")) continue;
        if (!copies.has(role)) {
          const r = await once(() => buildReport(seen.role(role, x.side), { report: x.report, ...span, siteId: null, showIn: "USD", parts: reportOf(x.report, x.side).parts, contractorId: null }));
          const name = `${r.title}, ${r.period}`;
          copies.set(role, await Promise.all(x.formats.map(async (f) => ({ filename: `${name}.${f === "PDF" ? "pdf" : "xlsx"}`, content: Buffer.from(f === "PDF" ? await reportPdf(r) : await reportXlsx(r)) }))));
        }
        const title = reportOf(x.report, x.side).title, period = periodText(span.from, span.to);
        mails.push({
          companyId: x.companyId, to: email, subject: `${title}, ${period}`, attachments: copies.get(role),
          ...letterOf({ company: seen.company.name, heading: title, parts: [{ text: `The report for ${period} is attached.` }, { button: "Open reports", href: `${appUrl()}/reports` }], foot: `Change who gets it, or stop it, at ${appUrl()}/reports` }),
        });
      }
      await db.transaction(async (tx) => { await touch(tx, x.companyId, { by: null, who: APP_NAME }); if (mails.length) await post(tx, mails); await tx.reportRuns.add({ companyId: x.companyId, report: x.report, at, by: APP_NAME }); });
      sent += mails.length;
    } catch (e) {
      // The turn is given back, so the next try is in ten minutes and not next week.
      console.error(`Scheduled report ${x.id} failed`, e);
      await db.reportSchedules.set({ id: x.id, nextAt: mine.nextAt }, { nextAt: new Date(+at + 10 * 60000) });
    }
  }
  return sent;
}

/** Late invoices are raised with finance the day after they fall due, then once a week. People who switched payment emails off are left out. */
export async function sendReminders() {
  const db = await getDb(), at = now(), { date: on, time } = local(at);
  if (time < "06:00") return 0;
  let sent = 0;
  for (const { id: companyId } of await working(db)) await once(async () => {
    for (const con of await getContractors(companyId)) for (const inv of con.invoices) {
      if (inv.balance <= 0 || inv.dueOn >= on || (inv.remindedOn && addDays(inv.remindedOn, 7) > on)) continue;
      try {
        sent += await db.transaction(async (tx) => {
          // Someone may have paid, or another server may have sent it, since the list was read.
          const now = await tx.invoices.one({ id: inv.id, remindedOn: inv.remindedOn, dueOn: inv.dueOn });
          if (!now) return 0;
          const mails: Mail[] = [];
          await touch(tx, companyId, { by: null, who: APP_NAME });
          await remind({ tx, companyId, mail: (m) => void mails.push({ companyId, ...m }) }, now, con, on, true);
          if (mails.length) await post(tx, mails);
          return mails.length ? 1 : 0;
        });
      } catch (e) { if (!(e instanceof Refuse)) console.error(`The reminder for invoice ${inv.id} failed`, e); }
    }
  });
  return sent;
}
