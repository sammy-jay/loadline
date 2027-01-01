import { APP_NAME } from "@/lib/app";
import { getDb, type Row } from "@/db";
import type { Session } from "@/lib/auth";
import { emailsOf } from "@/lib/alert-kinds";
import { now } from "@/lib/clock";
import { addDays, dayNumber, daysBetween, local, moment, monthName, wdm, weekday } from "@/lib/dates";
import { firstWord, litres, num, plural, signed, total } from "@/lib/format";
import { letterOf, type Part } from "@/lib/letter";
import { appUrl, post, type Mail } from "@/lib/mail";
import { once } from "@/lib/once";
import { can } from "@/lib/roles";
import { stockState } from "@/lib/calc";
import { canSeeActivity } from "./activity";
import { lastWeek } from "./ask";
import { decisions } from "./decisions";
import { loadEvents } from "./events";
import { seenBy } from "./session";
import { working } from "@/billing/state";
import { getAgo, getAgoServices, getAgoUses, getContractors, getRentals, getStock } from "./tables";

/** The start of someone's day: the figures, what waits for them, the week ahead and what happened yesterday. Null when there is nothing to say yet. */
export async function morningLetter(s: Session): Promise<Pick<Mail, "subject" | "body" | "html"> | null> {
  const db = await getDb(), id = s.company.id, on = local(now()).date, before = addDays(on, -1), url = appUrl(), role = s.user.role;
  const see = (x: Parameters<typeof can>[1]) => can(role, x, "View");
  const [needs, events, rentals, contractors, stock, ago, uses, services, log] = await Promise.all([
    decisions(s), loadEvents(s), getRentals(id, s.side), getContractors(id, s.side), getStock(id), getAgo(id, s.company.agoMinimum), getAgoUses(id), getAgoServices(id), db.activity.find({ companyId: id, at: { $gte: moment(before), $lt: moment(on) } }, { sort: { at: 1, id: 1 } }),
  ]);
  const done = log.filter((a) => canSeeActivity(role, a)), figures: { label: string; value: string }[] = [], parts: Part[] = [];
  const tanks = ago.find((a) => a.tanks.length);
  if (s.side === "in" && see("AGO tracker") && tanks) figures.push({ label: `AGO at ${tanks.site.name}`, value: litres(tanks.litres) });
  if (see("Service charges") && contractors.length) figures.push({ label: s.side === "in" ? "Owed to contractors" : "Owed to you", value: total(contractors.map((c) => ({ minor: c.balance, currency: c.currency })), "USD", s.company.fxRate) });
  if (see("Rentals") && rentals.length) figures.push({ label: s.side === "in" ? "Items on hire" : "Items out on hire", value: num(rentals.filter((r) => !r.returnedOn).length) });
  if (s.side === "in" && figures.length < 3 && see("Inventory") && stock.length) figures.push({ label: "Materials below minimum", value: num(stock.filter((x) => stockState(x).key === "low").length) });
  if (figures.length) parts.push({ figures });

  if (needs.length) parts.push({ title: `Waiting for someone (${needs.length})`, rows: needs.slice(0, 8).map((d) => ({ title: d.title, sub: d.who, pill: d.pill, tone: d.tone, right: d.amount ?? undefined, href: url + (d.href ?? "/overview") })), ...(needs.length > 8 ? { more: `And ${plural(needs.length - 8, "more thing")} on the overview.` } : {}) });
  const ahead = events.filter((e) => !e.quiet && e.on >= on && daysBetween(on, e.on) <= 6 && e.kind !== "late");
  if (ahead.length) parts.push({ title: "The next seven days", rows: ahead.slice(0, 10).map((e) => ({ title: e.title, sub: e.sub, right: e.on === on ? "Today" : wdm(e.on), href: url + (e.href ?? "/calendar") })), ...(ahead.length > 10 ? { more: `And ${num(ahead.length - 10)} more on the calendar.` } : {}) });

  const said: string[] = [];
  if (s.side === "in" && see("AGO tracker")) for (const a of ago) {
    const day = a.days.find((d) => d.on === before);
    if (!day?.used) continue;
    const off = a.average > 0 ? Math.round((day.used / a.average - 1) * 100) : 0, most = uses.filter((u) => u.siteId === a.site.id && u.on === before).sort((x, y) => y.litres - x.litres)[0];
    said.push(`${a.site.name} used ${litres(day.used)} of AGO, ${Math.abs(off) < 5 ? "close to the usual amount" : `${signed(off)}% against the last seven days`}.${most ? ` ${services.find((x) => x.id === most.serviceId)?.name ?? "One service"} used the most, ${litres(most.litres)}.` : ""}`);
  }
  if (done.length) said.push(`${plural(done.length, "change")} in ${APP_NAME}: ${done.filter((a) => a.short).slice(-4).map((a) => a.short).join("; ") || done.slice(-3).map((a) => a.title).join("; ")}.`);
  if (said.length) parts.push({ title: "Yesterday", rows: said.map((x) => ({ title: x })) });
  // On Mondays the week that ended is summed up as well. The figures are the ones on the Ask page.
  if (weekday(on) === "Monday" && see("Rentals") && rentals.length) { const w = await lastWeek(s), rows = w.rows.filter((r) => !r.sub.startsWith("To do")); parts.push({ title: "Last week", rows: rows.map((r) => ({ title: r.label, sub: r.sub, right: r.value, href: url + r.href })) }); }
  if (!needs.length && !ahead.length && !said.length) return null;
  parts.push({ button: `Open ${APP_NAME}`, href: `${url}/overview` });

  const how = emailsOf({ role, emails: s.user.emails }).summary === "week" ? "Monday to Friday" : "every morning";
  return {
    subject: `${weekday(on)}: ${needs.length ? `${plural(needs.length, "thing")} waiting` : "nothing is waiting"}, ${s.company.name}`,
    ...letterOf({ company: s.company.name, heading: `Good morning, ${firstWord(s.user.name)}`, parts: [{ text: `${weekday(on)} ${dayNumber(on)} ${monthName(on)}. ${needs.length ? "This is what needs a look today." : "Nothing is waiting for a decision."}` }, ...parts], foot: `You get this ${how}. Change it at ${url}/settings` }),
  };
}

/** Sends the morning summary to everyone whose time has come. A server that starts late still sends it, up to four hours after. */
export async function sendSummaries() {
  const db = await getDb(), { date, time } = local(now()), weekend = ["Saturday", "Sunday"].includes(weekday(date)), minutes = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3);
  let sent = 0;
  for (const { id } of await working(db)) {
    const due = (await db.users.find({ companyId: id, status: "active", summaryOn: { $ne: date } })).filter((u: Row<"users">) => {
      const e = emailsOf(u), late = minutes(time) - minutes(e.at);
      return e.summary !== "off" && !(e.summary === "week" && weekend) && late >= 0 && late < 240;
    });
    if (!due.length) continue;
    await once(async () => {
      const seen = await seenBy(db, id);
      for (const u of due) {
        if (!seen || !(await db.users.take({ id: u.id, summaryOn: { $ne: date } }, { summaryOn: date }))) continue;
        try {
          const letter = await morningLetter(seen.as(u));
          if (letter) { await post(db, [{ companyId: id, to: `${u.name} <${u.email}>`, ...letter }]); sent++; }
        } catch (e) { console.error(`The summary for person ${u.id} failed`, e); }
      }
    });
  }
  return sent;
}
