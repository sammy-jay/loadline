import { getDb } from "@/db";
import { sendAlerts } from "@/data/alerts";
import { sendReminders, sendReports } from "@/data/due";
import { sendSummaries } from "@/data/summary";
import { runBilling } from "@/billing/bills";
import { fault } from "./faults";
import { remindShares } from "@/data/share";
import { deliver } from "./mail";

/** Everything the app does by itself. Safe to call as often as you like, and from several servers at once. */
export async function beat() {
  const db = await getDb();
  const step = async (name: string, run: () => Promise<number>) => { try { return await run(); } catch (e) { await fault(name, e); return 0; } };
  const reports = await step("Scheduled reports", sendReports), reminders = await step("Reminders", sendReminders), alerts = await step("Alerts", sendAlerts), summaries = await step("Summaries", sendSummaries), billing = await step("Billing", runBilling), shares = await step("Shared hires", remindShares);
  const mail = await deliver(db);
  return { reports, reminders, alerts, summaries, billing, shares, ...mail };
}

const store = globalThis as unknown as { __loadlineHeart?: ReturnType<typeof setInterval> };
/** Runs once a minute for as long as the server is up. */
export function startHeart() {
  if (store.__loadlineHeart) return;
  let busy = false;
  const go = async () => {
    if (busy) return;
    busy = true;
    try {
      const db = await getDb(), clock = new Date();
      await db.jobs.put({ id: "beat" }, {}).catch(() => {});
      // With several servers, one of them does the work each minute. The rest look again a minute later.
      if (await db.jobs.take({ id: "beat", until: { $lte: clock } }, { until: new Date(+clock + 50000) })) await beat();
    } catch (e) { await fault("The background work", e); }
    busy = false;
  };
  store.__loadlineHeart = setInterval(go, 60000);
  setTimeout(go, 5000);
}
