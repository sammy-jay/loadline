import { APP_NAME } from "@/lib/app";
import { getDb, type DB, type Row } from "@/db";
import type { Alert, Side } from "@/db/schema";
import { sidesOf } from "@/lib/sides";
import { contractState, getBudgets, getEquipment, spending } from "./finder";
import { ALERT_KINDS, emailsOf, type AlertKind } from "@/lib/alert-kinds";
import { rentalState, dueState } from "@/lib/calc";
import { ratesNow } from "@/lib/hire";
import { now, today } from "@/lib/clock";
import { daysBetween, dMonth, local, wdm } from "@/lib/dates";
import { litres, money, num, plural } from "@/lib/format";
import { letterOf, type Part } from "@/lib/letter";
import { appUrl, post, type Mail } from "@/lib/mail";
import { once } from "@/lib/once";
import { getAgo, getBackloads, getContractors, getDeliveries, getFiles, getRentals, getStock, papersToChase } from "./tables";
import { seenBy } from "./session";
import { working } from "@/billing/state";

type State = Pick<Alert, "key" | "kind" | "title" | "sub" | "href" | "tone" | "siteId"> & { /** It is true because a day has come, not because someone changed something. */ dated?: true };
const DAY = 86400000, MORNING = "06:00", MOST = 12;
const inDays = (n: number) => (n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

const both = async <T>(co: Row<"companies">, read: (side: Side) => Promise<T[]>) => (await Promise.all(sidesOf(co.kind).map(read))).flat();
/** Everything that is low, late or close, right now. */
export async function conditions(company: Row<"companies">, sites: Row<"sites">[]): Promise<State[]> {
  const id = company.id, on = today(), clock = now(), out: State[] = [];
  const site = (x: number | null) => sites.find((s) => s.id === x)?.name ?? "";
  const [stock, ago, rentals, contractors, files, loads, deliveries] = await Promise.all([getStock(id), getAgo(id, company.agoMinimum), both(company, (side) => getRentals(id, side)), both(company, (side) => getContractors(id, side)), getFiles(id), getBackloads(id), getDeliveries(id)]);

  for (const x of stock) if (x.onHand < x.minimum) {
    const none = x.onHand <= 0;
    out.push({ key: `stock:${x.id}:${none ? "out" : "low"}`, kind: "stock", tone: none ? "red" : "yellow", siteId: x.siteId, href: `/inventory?id=${x.id}`,
      title: `${none ? "Out of stock" : "Low stock"} at ${site(x.siteId)}: ${x.name}`, sub: `${num(x.onHand, 2)}${x.unit === "off" ? "" : ` ${x.unit}`} on hand, the minimum is ${num(x.minimum, 2)}. ${x.atRepair ? `${num(x.atRepair, 2)} at repair.` : `Order ${num(x.minimum - x.onHand, 2)} or more.`}` });
  }
  for (const a of ago) {
    if (a.minimumOn && a.tanks.length) {
      const days = daysBetween(on, a.minimumOn), below = a.litres < company.agoMinimum;
      const left = `${litres(a.litres)} left, ${a.average > 0 ? `about ${litres(a.average)} used a day` : "no use recorded yet"}`;
      if (below) out.push({ key: `ago:${a.site.id}:below`, kind: "ago", tone: "red", siteId: a.site.id, href: "/ago", title: `AGO is below its minimum at ${a.site.name}`, sub: `${left}. The minimum is ${litres(company.agoMinimum)}.` });
      else if (days <= 3) out.push({ key: `ago:${a.site.id}:near`, kind: "ago", tone: "yellow", siteId: a.site.id, href: "/ago", title: `AGO at ${a.site.name} reaches its minimum ${inDays(days)}`, sub: `${left}. It falls below ${litres(company.agoMinimum)} on ${wdm(a.minimumOn)}.`, dated: true });
    }
    for (const d of a.deliveries) if (d.status === "short" && daysBetween(d.on, on) <= 14) out.push({ key: `ago:${a.site.id}:short:${d.id}`, kind: "ago", tone: "red", siteId: a.site.id, href: "/ago", title: `An AGO delivery was ${litres(d.short)} short`, sub: [d.supplier, d.waybill, `${litres(d.litres)} on ${wdm(d.on)}`].filter(Boolean).join(", ") });
  }
  for (const r of rentals) {
    const st = rentalState(r, on, company.warnDays), who = `${r.contractor}, ${r.code}`;
    const day = money(ratesNow(r, on).dayRate, r.currency);
    if (st.key === "late") out.push({ key: `rental:${r.id}:late:${r.endOn}`, kind: "rentals", tone: "red", siteId: r.siteId, href: `/rentals?id=${r.id}`, title: `${r.name} is past off-hire`, sub: `${who}. It should have ended on ${dMonth(r.endOn)} and still costs ${day} a day.`, dated: true });
    // Seven days before, three days before and on the day itself. Each is its own message, and each goes out once.
    const near = st.key === "hire" || st.key === "ending" ? [0, 3, 7].find((n) => st.left <= n) : undefined;
    if (near !== undefined) out.push({ key: `rental:${r.id}:ending:${r.endOn}:${near}`, kind: "rentals", tone: "yellow", siteId: r.siteId, href: `/rentals?id=${r.id}`, title: `${r.name} ends ${inDays(st.left)}`, sub: `${who}. Extend it or ask for off-hire before ${dMonth(r.endOn)}. After that it costs ${day} a day.`, dated: true });
  }
  // Late invoices have their own weekly reminder, so only the ones about to fall due are here.
  for (const c of contractors) for (const i of c.invoices) {
    const d = dueState(i.balance, i.dueOn, on);
    if (d.key === "soon" && d.days <= 3) out.push({ key: `invoice:${i.id}:soon:${i.dueOn}`, kind: "money", tone: "yellow", siteId: null, href: `/contractors/${c.id}`, title: `${money(i.balance, c.currency)} ${c.side === "out" ? "from" : "to"} ${c.name} is due ${inDays(d.days)}`, sub: `${i.number ? `Invoice ${i.number}` : `${i.period} invoice`}, due on ${wdm(i.dueOn)}`, dated: true });
  }
  for (const c of contractors) { const st = c.side === "out" ? null : contractState(c, on); if (st?.tone) out.push({ key: `contract:${c.id}:${st.pct !== null && st.pct >= 80 ? (st.pct >= 100 ? 100 : 80) : ""}:${st.left !== null && st.left <= 30 ? (st.left < 0 ? "over" : "near") : ""}`, kind: "money", tone: st.tone, siteId: null, href: `/contractors/${c.id}`, title: `Contract with ${c.name} needs a look`, sub: `${st.text}.`, dated: true }); }
  if (sidesOf(company.kind).includes("in")) { const spent = await spending(id, company.fxRate); for (const b of await getBudgets(id)) { const x = spent.get(b.id)!; if (!b.closedAt && x.pct >= 80) out.push({ key: `budget:${b.id}:${x.pct >= 100 ? 100 : 80}`, kind: "money", tone: x.pct >= 100 ? "red" : "yellow", siteId: null, href: `/budgets?id=${b.id}`, title: x.pct >= 100 ? `Budget ${b.name} is used up` : `Budget ${b.name} is at 80% or more`, sub: `The budget is ${money(b.amount, b.currency)}.`, dated: true }); } }
  if (sidesOf(company.kind).includes("out")) for (const e of await getEquipment(id)) if (!e.retiredAt) for (const [what, d] of [["Certificate", e.certificateOn], ["Inspection", e.inspectDueOn], ["Service", e.serviceDueOn]] as const) { const left = d ? daysBetween(on, d) : 99, step = left < 0 ? "over" : [7, 14, 30].find((n) => left <= n); if (step !== undefined) out.push({ key: `gear:${e.id}:${what}:${d}:${step}`, kind: "papers", tone: left < 0 ? "red" : "yellow", siteId: null, href: `/equipment?id=${e.id}`, title: `${what} of ${e.name} ${left < 0 ? "is overdue" : `is due ${inDays(left)}`}`, sub: `${e.code}, ${dMonth(d!)}`, dated: true }); }
  for (const p of papersToChase(files, on)) {
    const who = contractors.find((c) => c.id === p.file.contractorId)?.name ?? p.file.belongsLabel;
    out.push({ key: `file:${p.file.id}:${p.state}:${p.file.expiresOn ?? ""}${p.state === "expiring" ? `:${p.days <= 7 ? 7 : p.days <= 14 ? 14 : 30}` : ""}`, kind: "papers", tone: p.state === "expiring" ? "yellow" : "red", siteId: null, href: `/files/${p.file.id}`, dated: true,
      title: p.state === "missing" ? `${p.name} is missing` : p.state === "expired" ? `${p.name} has expired` : `${p.name} expires ${inDays(p.days)}`, sub: [who, p.file.expiresOn && dMonth(p.file.expiresOn)].filter(Boolean).join(", ") });
  }
  for (const b of loads) {
    const units = plural(b.lines.length, "unit");
    const left = b.receivedAt ? b.lines.filter((l) => l.reason === "Waste" && !l.missing && !l.disposal).length : 0, waits = b.receivedAt ? daysBetween(local(b.receivedAt).date, on) : 0;
    if (left && waits >= 7 && waits <= 60) out.push({ key: `load:${b.id}:waste`, kind: "loads", tone: "yellow", siteId: null, href: `/backload/${b.id}`, title: `Waste from ${b.number} has no disposal paper`, sub: `${plural(left, "unit")} at ${b.to.port} for ${waits} days`, dated: true });
    if (b.status === "sailing" && b.dueAt && +clock - +b.dueAt > 2 * 3600000) out.push({ key: `load:${b.id}:late`, kind: "loads", tone: "red", siteId: null, href: `/backload/${b.id}`, title: `${b.number} has not been received`, sub: `${b.vessel}, ${units}. It was due at ${b.to.port} on ${wdm(local(b.dueAt).date)}, ${local(b.dueAt).time}.` });
    if ((b.status === "packing" || b.status === "checked") && b.sailOn >= on && daysBetween(on, b.sailOn) <= 1) out.push({ key: `load:${b.id}:soon:${b.sailOn}`, kind: "loads", tone: "yellow", siteId: null, href: `/backload/${b.id}`, title: `${b.number} sails ${inDays(daysBetween(on, b.sailOn))} and is not loaded`, sub: `${b.vessel}, ${units}, ${b.from.name} to ${b.to.port}`, dated: true });
  }
  for (const d of deliveries) if (d.status === "expected" && d.dueOn < on && daysBetween(d.dueOn, on) <= 30) out.push({ key: `delivery:${d.id}:late:${d.dueOn}`, kind: "loads", tone: "yellow", siteId: d.siteId, href: d.stockId ? `/inventory?id=${d.stockId}` : "/calendar", title: `Not arrived yet: ${d.longLabel}`, sub: [d.supplier, d.waybill, `expected on ${wdm(d.dueOn)}`].filter(Boolean).join(", "), dated: true });
  return out;
}

/** Compares what is true now with what was true before. New reasons are written down, old ones are closed. */
async function note(db: DB, companyId: number, list: State[]) {
  const early = local(now()).time < MORNING, clock = new Date();
  const had = new Map((await db.alerts.find({ companyId, event: false })).map((a) => [a.key, a]));
  for (const { dated, ...x } of list) {
    const a = had.get(x.key);
    had.delete(x.key);
    if (!a) { if (!(dated && early)) await db.alerts.put({ companyId, key: x.key }, { ...x, at: clock }); continue; }
    // Back after more than a day: that is news again. Sooner than that, nobody needs a second email.
    const again = a.goneAt && +clock - +a.goneAt > DAY;
    if (a.goneAt || a.title !== x.title || a.sub !== x.sub) await db.alerts.set({ id: a.id }, { ...x, goneAt: null, ...(again ? { told: [], at: clock } : {}) });
  }
  for (const a of had.values()) {
    if (!a.goneAt) await db.alerts.set({ id: a.id }, { goneAt: clock });
    else if (+clock - +a.goneAt > 2 * DAY) await db.alerts.remove({ id: a.id });
  }
  await db.alerts.remove({ companyId, event: true, at: { $lt: new Date(+clock - 7 * DAY) } });
}

const HEADS: Record<AlertKind, string> = { stock: "Stock", ago: "AGO", rentals: "Hires", shared: "Shared hires", money: "Payments", loads: "Loads and deliveries", papers: "Papers", team: "Team" };
export function alertLetter(company: string, name: string, list: Pick<Alert, "kind" | "title" | "sub" | "href" | "tone">[]): Pick<Mail, "subject" | "body" | "html"> {
  const url = appUrl(), one = list.length === 1 ? list[0] : null;
  const parts: Part[] = one ? [{ text: one.sub }, { button: `Open it in ${APP_NAME}`, href: url + one.href }]
    : [...ALERT_KINDS.flatMap((k): Part[] => {
      const own = list.filter((a) => a.kind === k).sort((a, b) => Number(b.tone === "red") - Number(a.tone === "red"));
      return own.length ? [{ title: HEADS[k], rows: own.slice(0, MOST).map((a) => ({ title: a.title, sub: a.sub, href: url + a.href, ...(a.tone === "red" ? { pill: "Now", tone: "red" as const } : {}) })), ...(own.length > MOST ? { more: `And ${num(own.length - MOST)} more in ${APP_NAME}.` } : {}) }] : [];
    }), { button: `Open ${APP_NAME}`, href: `${url}/overview` }];
  const subject = one ? one.title : `${list.length} things to look at, ${company}`;
  return { subject, ...letterOf({ company, heading: one ? one.title : `${list.length} things to look at`, parts, foot: `You get this because of your email choices in ${APP_NAME}. Change them at ${url}/settings` }) };
}

/** Emails each person what is new for them, all in one letter. Nobody hears about the same thing twice. */
async function tell(db: DB, company: Row<"companies">) {
  // A short wait gathers changes that belong together, such as a whole stock count.
  const clock = new Date(), fresh = await db.alerts.find({ companyId: company.id, goneAt: null, at: { $gte: new Date(+clock - 2 * DAY), $lte: new Date(+clock - gather()) } }, { sort: { id: 1 } });
  if (!fresh.length) return 0;
  let sent = 0;
  for (const u of await db.users.find({ companyId: company.id, status: "active" })) {
    const want = emailsOf(u).on, mine: Row<"alerts">[] = [];
    for (const a of fresh) {
      if (!want.includes(a.kind) || a.told.includes(u.id) || a.by === u.id || (u.siteId && a.siteId && a.siteId !== u.siteId)) continue;
      // Marking it first means two servers never both send it.
      if (await db.alerts.mark({ id: a.id }, "told", u.id)) mine.push(a);
    }
    if (!mine.length) continue;
    await post(db, [{ companyId: company.id, to: `${u.name} <${u.email}>`, ...alertLetter(company.name, u.name, mine) }]);
    sent++;
  }
  return sent;
}
const gather = () => (process.env.NODE_ENV === "test" ? 0 : 45000);

/** Checks companies where something changed, and every company each quarter of an hour because time passes too. */
export async function sendAlerts() {
  const db = await getDb();
  let sent = 0;
  for (const { id } of await working(db)) {
    try {
      await once(async () => {
        const pulse = await db.pulse.one({ id }), rev = pulse?.rev ?? 0, clock = new Date();
        if (!pulse || pulse.checked !== rev || !pulse.checkedAt || +clock - +pulse.checkedAt >= 15 * 60000) {
          const seen = await seenBy(db, id);
          if (!seen) return;
          await note(db, id, await conditions(seen.company, seen.sites));
          await db.pulse.put({ id }, { checked: rev, checkedAt: clock, ...(pulse ? {} : { at: clock }) });
        }
        const company = await db.companies.one({ id });
        if (company) sent += await tell(db, company);
      });
    } catch (e) { console.error(`Alerts of company ${id} failed`, e); }
  }
  return sent;
}

