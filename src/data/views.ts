import type { Session } from "@/lib/auth";
import { getDb } from "@/db";
import { can, type Section } from "@/lib/roles";
import { partsOf, reportOf, reportsOf } from "@/lib/reports";
import { emailsOf } from "@/lib/alert-kinds";
import { today } from "@/lib/clock";
import { addDays, addMonths, dayOrToday, dm, local } from "@/lib/dates";
import { firstWord, num } from "@/lib/format";
import { appUrl, mailbox } from "@/lib/mail";
import { priceOf } from "@/lib/plan";
import { connected, keyOf } from "@/billing/keys";
import { standingOf } from "@/billing/state";
import { lineOutcome } from "@/lib/outcome";
import { listActivity, MOST } from "./activity-list";
import { loadEvents } from "./events";
import { rentalHistory } from "./history";
import { fileHref } from "./links";
import { loadOverview } from "./overview";
import { buildReport, mayHave, readOptions } from "./report";
import { canSeeFile } from "./search";
import { aiThere, monthLimit, usedThisMonth } from "@/ai/run";
import { loadAsk } from "./ask";
import { ahead, getChecks, getEquipment, runsOut, trackRecord } from "./finder";
import { qr } from "@/lib/qr";
import { getShares } from "./share";
import { loadBill, loadBudgets, loadCounts, loadDrafts, loadEquipment, loadQuotes, loadRequests, loadSavings, loadTickets } from "./views-more";
import { loadShell } from "./shell";
import { getAgo, getAgoServices, getAgoUses, getBackloads, getContractors, getDeliveries, getFiles, getHistory, getRentals, getStock, getTanks, paperName, paperNote, paperPill, papersToChase } from "./tables";

/** The parts of the address a page reads its records by. */
export type Ask = Record<string, string | undefined>;
type View<D> = {
  /** The area a role must be able to see. */
  need?: Section;
  keys?: string[];
  /** Null when the record is not there. */
  load(s: Session, q: Ask): Promise<D | null>;
};
const view = <D>(v: View<D>) => v;
const isDay = (d: string | undefined) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) ? d : null);

export const findBackload = async (s: Session, id?: string) => (await getBackloads(s.company.id)).find((x) => String(x.id) === id) ?? null;
export const findContractor = async (s: Session, id?: string) => (await getContractors(s.company.id, s.side)).find((x) => String(x.id) === id) ?? null;
export const findFile = async (s: Session, id?: string) => (await getFiles(s.company.id)).find((x) => String(x.id) === id && canSeeFile(s.user.role, x)) ?? null;

/** Is this company connected to ours? Only its name and where it stands, nothing from its own records. */
async function linkOf(s: Session, linkId: number | null) {
  const l = linkId ? await (await getDb()).links.one({ id: linkId }) : null;
  return l && (l.fromId === s.company.id || l.toId === s.company.id) ? { status: l.status, email: l.fromId === s.company.id ? l.email : "", ours: l.fromId === s.company.id, at: (l.openedAt ?? l.at).toISOString() } : null;
}
/** What each page shows. The first look comes with the page, and every later one through /api/view. */
export const views = {
  shell: view({ load: loadShell }),
  overview: view({ load: loadOverview }),
  activity: view({
    keys: ["days", "from", "to"],
    async load(s, q) {
      const on = today(), days = ["1", "7", "30"].includes(q.days ?? "") ? q.days! : isDay(q.from) ? "pick" : "30";
      const to = (days === "pick" && isDay(q.to)) || on, from = days === "pick" ? isDay(q.from)! : addDays(on, days === "1" ? 0 : -Number(days));
      const rows = await listActivity(s, from, to);
      return { days, from, to, full: rows.length >= MOST, rows: rows.map(({ id, at, who, whoSub, title, sub, before, after, kind, area, tone }) => ({ id, at: at.toISOString(), who, whoSub, title, sub, before, after, kind, area, tone })) };
    },
  }),
  ago: view({
    need: "AGO tracker",
    async load(s) {
      const id = s.company.id;
      const [sites, tanks, services, uses] = await Promise.all([getAgo(id, s.company.agoMinimum), getTanks(id), getAgoServices(id), getAgoUses(id)]);
      const dips = sites[0]?.dips ?? [];
      return {
        sites: sites.map(({ dips: _, ...x }) => ({ ...x, uses: uses.filter((u) => u.siteId === x.site.id).map(({ siteId: __, ...u }) => u) })), dips, services,
        tanks: tanks.map((x) => { const d = dips.find((y) => y.tankId === x.id); return { id: x.id, siteId: x.siteId, capacity: x.capacity, name: x.name, litres: x.litres, dip: d ? { on: d.on, litres: d.litres, records: d.records } : null }; }),
      };
    },
  }),
  backloads: view({ need: "Backload", load: async (s) => ({ rows: await getBackloads(s.company.id) }) }),
  backload: view({
    need: "Backload", keys: ["id"],
    async load(s, q) {
      const b = await findBackload(s, q.id);
      if (!b) return null;
      const [stock, rentals, files] = await Promise.all([getStock(s.company.id), getRentals(s.company.id, s.side), getFiles(s.company.id)]);
      return { b, files: files.filter((f) => f.entity === "backload" && f.entityId === b.id && !f.missing && canSeeFile(s.user.role, f)).map((f) => ({ id: f.id, name: f.name })), outcomes: b.lines.map((l) => lineOutcome(l, { from: b.from.name, to: b.to.name, stock, rentals })) };
    },
  }),
  calendar: view({
    async load(s) {
      const id = s.company.id, on = today(), see = (x: Section) => can(s.user.role, x, "View");
      const [events, ago, backloads, rentals] = await Promise.all([loadEvents(s), getAgo(id, s.company.agoMinimum), getBackloads(id), getRentals(id, s.side)]);
      const a = see("AGO tracker") ? ago.find((x) => x.tanks.length) : undefined;
      return {
        events, ago: a ? { site: a.site.name, litres: a.litres, capacity: a.capacity, days: a.days.map(({ on, opening, received, used, closing }) => ({ on, opening, received, used, closing })), forecast: a.forecast } : null,
        units: see("Backload") ? backloads.map((b) => ({ on: b.sailOn, n: b.lines.length, gone: b.sailOn <= on })) : null,
        routes: backloads.map((b): [number, string] => [b.id, `${b.from.name} to ${b.to.port.split(" ")[0]}`]),
        rentals: see("Rentals") ? rentals.filter((r) => !r.returnedOn).map((r) => ({ id: r.id, name: r.name, shortName: r.shortName, startOn: r.startOn, endOn: r.endOn })) : [],
      };
    },
  }),
  contractors: view({
    async load(s) {
      const id = s.company.id, on = today(), money = can(s.user.role, "Service charges", "View");
      const [cons, rentals, files] = await Promise.all([getContractors(id, s.side), getRentals(id, s.side), getFiles(id)]);
      const chase = papersToChase(files, on).filter((p) => p.file.contractorId);
      return {
        rows: cons.map((c) => {
          const p = chase.find((x) => x.file.contractorId === c.id);
          return {
            id: c.id, name: c.name, shortName: c.shortName, service: c.service, contractNo: c.contractNo, currency: c.currency, onHire: rentals.filter((r) => r.contractorId === c.id && !r.returnedOn).length, balance: money ? c.balance : 0, dueOn: money ? c.next?.dueOn ?? null : null,
            papers: p ? { tone: paperPill(p).tone, label: paperNote(p) } : files.some((f) => f.contractorId === c.id && f.type === "Certificate") ? { tone: "green" as const, label: "Valid" } : { tone: "grey" as const, label: "None yet" },
          };
        }),
        chase: chase.map((p) => ({ id: p.file.id, name: p.name, who: cons.find((c) => c.id === p.file.contractorId)?.name ?? "", expiresOn: p.file.missing ? null : p.file.expiresOn, state: p.state, asked: !!p.file.askedAt, ...paperPill(p) })),
      };
    },
  }),
  contractor: view({
    keys: ["id"],
    async load(s, q) {
      const c = await findContractor(s, q.id);
      if (!c) return null;
      const id = s.company.id, on = today(), money = can(s.user.role, "Service charges", "View"), hire = can(s.user.role, "Rentals", "View");
      const [rentals, files, history] = await Promise.all([getRentals(id, s.side), getFiles(id), getHistory(id, "contractor")]);
      const own = rentals.filter((r) => r.contractorId === c.id), papers = files.filter((f) => f.contractorId === c.id && canSeeFile(s.user.role, f));
      const past = [
        ...history.filter((h) => h.entityId === c.id).map((h) => ({ on: local(h.at).date, text: h.text })),
        ...(money ? c.invoices.flatMap((i) => [...(i.dueOn < on ? [{ on: i.dueOn, text: `${i.number ?? i.period} fell due` }] : []), ...(i.paidOn && i.balance <= 0 ? [{ on: i.paidOn, text: `${i.number ?? i.period} paid` }] : [])]) : []),
        ...(hire ? own.flatMap((r) => [...(r.startOn <= on ? [{ on: r.startOn, text: `${r.shortName} went on hire` }] : []), ...(r.returnedOn ? [{ on: r.returnedOn, text: `${r.shortName} returned` }] : [])]) : []),
      ].sort((a, b) => b.on.localeCompare(a.on));
      return {
        record: money ? trackRecord(c, files, await getChecks(id), on) : null, link: await linkOf(s, c.linkId), past, rentals: hire ? own.sort((a, b) => Number(!!a.returnedOn) - Number(!!b.returnedOn)) : [],
        c: money ? c : { ...c, invoices: [], next: null, balance: 0, certified: 0, paid: 0, contractValue: 0, openingCertified: 0, openingPaid: 0 },
        files: papers.map((f) => ({ id: f.id, name: f.name, type: f.type, addedBy: f.addedBy, expiresOn: f.expiresOn, missing: f.missing, entity: f.entity, entityId: f.entityId })),
      };
    },
  }),
  files: view({
    async load(s) {
      const files = (await getFiles(s.company.id)).filter((f) => canSeeFile(s.user.role, f)), cons = await getContractors(s.company.id, s.side);
      return {
        rows: files.map((f) => ({ id: f.id, name: f.name, type: f.type, bytes: f.bytes, missing: f.missing, label: f.belongsLabel, sub: f.belongsSub, href: fileHref(f), addedBy: f.addedBy, addedOn: f.addedOn, expiresOn: f.expiresOn, keys: [f.details.waybill, f.details.supplier].filter(Boolean).join(" ") })).sort((a, b) => Number(a.missing) - Number(b.missing)),
        chase: papersToChase(files, today()).map((p) => { const con = cons.find((c) => c.id === p.file.contractorId); return { id: p.file.id, asked: !!p.file.askedAt, who: con?.name ?? p.file.belongsLabel, name: p.name.toLowerCase(), state: p.state, days: p.days, reach: !!con?.contactEmail }; }),
      };
    },
  }),
  file: view({
    keys: ["id"],
    async load(s, q) {
      const f = await findFile(s, q.id);
      if (!f) return null;
      const db = await getDb(), d = f.details;
      // A waybill that says more than was counted in.
      let gap: { title: string; text: string } | null = null;
      if (f.entity === "stock" && f.entityId && d.waybill && d.sent) {
        const got = await db.movements.find({ companyId: s.company.id, stockId: f.entityId, reference: d.waybill, quantity: { $gt: 0 } });
        const counted = got.reduce((n, m) => n + m.quantity, 0), unit = (await getStock(s.company.id)).find((x) => x.id === f.entityId)?.unit ?? "";
        const what = f.belongsLabel.split(" ").pop()!.toLowerCase(), u = unit === "off" ? "" : ` ${unit}`;
        if (got.length && counted < d.sent) gap = { title: `${num(d.sent - counted)}${u} of ${what} is missing`, text: `The waybill says ${num(d.sent)}${u}. ${got[0].by} counted ${num(counted)}${u}.` };
      }
      const con = (await getContractors(s.company.id, s.side)).find((c) => c.id === f.contractorId);
      return {
        gap, contact: con?.contactEmail ? firstWord(con.contactName ?? con.name) : null,
        f: { id: f.id, name: f.name, type: f.type, bytes: f.bytes, mime: f.mime, kept: !!f.storageKey, missing: f.missing, addedBy: f.addedBy, addedOn: f.addedOn, expiresOn: f.expiresOn, visibility: f.visibility, versions: f.versions, asked: !!f.askedAt, label: f.belongsLabel, sub: f.belongsSub, entity: f.entity, entityId: f.entityId, href: fileHref(f), details: { waybill: d.waybill ?? "", supplier: d.supplier ?? "", sent: d.sent ?? null }, from: f.type === "Photo" ? "" : con?.name ?? "" },
      };
    },
  }),
  inventory: view({
    need: "Inventory", keys: ["received"],
    async load(s, q) {
      const id = s.company.id, on = today(), db = await getDb();
      const [stock, deliveries, backloads, moves] = await Promise.all([getStock(id), getDeliveries(id), getBackloads(id), db.movements.find({ companyId: id }, { sort: { at: -1, id: -1 }, limit: 2000 })]);
      const done = backloads.find((b) => String(b.id) === q.received && b.status === "received");
      return {
        rows: stock.map((x) => ({
          id: x.id, name: x.name, code: x.code, serial: x.serial, siteId: x.siteId, unit: x.unit, onHand: x.onHand, minimum: x.minimum, atRepair: x.atRepair,
          countedOn: x.countedAt ? local(x.countedAt).date : null,
          vessel: backloads.filter((b) => b.status === "sailing").flatMap((b) => b.lines.filter((l) => l.toStockId === x.id && l.quantity).map((l) => ({ backloadId: b.id, number: b.number, quantity: l.quantity!, dueAt: b.dueAt?.toISOString() ?? null }))),
          coming: deliveries.filter((d) => d.stockId === x.id && d.status !== "received").map((d) => ({ id: d.id, quantity: d.quantity ?? 0, unit: d.unit ?? x.unit, waybill: d.waybill, supplier: d.supplier, dueOn: d.dueOn, arrived: d.status === "arrived" })),
          waybills: deliveries.filter((d) => d.stockId === x.id && d.waybill).map((d) => d.waybill!),
          past: moves.filter((m) => m.stockId === x.id && m.note).slice(0, 8).map((m) => ({ on: dm(local(m.at).date), text: m.note! })),
        })),
        moves: moves.slice(0, 60).map((m) => ({ id: m.id, at: m.at.toISOString(), title: m.title, movement: m.movement, reference: m.reference, quantity: m.quantity, by: m.by })),
        movedToday: moves.filter((m) => local(m.at).date === on).length,
        received: done ? { id: done.id, number: done.number, items: done.lines.filter((l) => l.toStockId && !l.missing).reduce((n, l) => n + (l.quantity ?? 0), 0), site: done.to.name } : null,
      };
    },
  }),
  rentals: view({
    need: "Rentals",
    async load(s) {
      const id = s.company.id, on = today();
      const [rentals, files, history, shares] = await Promise.all([getRentals(id, s.side), getFiles(id), getHistory(id, "rental"), getShares(id)]);
      const chase = papersToChase(files, on);
      return { rows: rentals.map((r) => ({
        ...r, site: s.sites.find((x) => x.id === r.siteId)?.name ?? "", past: rentalHistory(r, history, on), share: shares.get(r.id) ?? null,
        files: files.filter((f) => f.entity === "rental" && f.entityId === r.id && canSeeFile(s.user.role, f)).map((f) => { const p = chase.find((c) => c.file.id === f.id); return { id: f.id, name: paperName(f), pill: p ? paperPill(p) : null }; }),
      })) };
    },
  }),
  charges: view({
    need: "Service charges",
    async load(s) {
      const [rows, files] = await Promise.all([getContractors(s.company.id, s.side), getFiles(s.company.id)]);
      const wrong = s.side === "in" ? [...(await getChecks(s.company.id)).keys()] : [];
      return { rows, wrong, drafts: await loadDrafts(s), papers: files.filter((f) => f.type === "Invoice" && f.entity === "invoice" && canSeeFile(s.user.role, f)).map((f): [number, number] => [f.entityId!, f.id]) };
    },
  }),
  reports: view({
    async load(s) {
      const role = s.user.role, last = await (await getDb()).reportRuns.find({ companyId: s.company.id }, { sort: { at: -1, id: -1 }, limit: 500 });
      const open = reportsOf(s.side).filter((k) => ((k !== "statement" && k !== "money") || can(role, "Service charges", "View")) && (k !== "backload" || can(role, "Backload", "View")));
      const id = s.company.id, on2 = today(), money = can(role, "Service charges", "View") && can(role, "Rentals", "View");
      return { ahead: money ? ahead(await getRentals(id, s.side), on2) : [], runsOut: s.side === "in" && can(role, "Inventory", "View") ? (await runsOut(id, on2)).slice(0, 8) : [], list: open.map((k) => { const x = last.find((r) => r.report === k); return { key: k, last: x ? { on: local(x.at).date, by: x.by } : null }; }) };
    },
  }),
  preview: view({
    keys: ["report", "period", "from", "to", "site", "contractor", "parts", "money"],
    async load(s, q) {
      const o = readOptions(s, (k) => q[k] ?? null), r = await buildReport(s, o), on = today();
      return {
        r, o, picks: partsOf(s.side).filter(([p]) => mayHave(s, p)),
        months: Array.from({ length: 6 }, (_, n) => addMonths(on, -n)), title: o.report === "monthly" && r.title === reportOf("monthly", s.side).title ? `${r.title} report` : r.title,
      };
    },
  }),
  ask: view({ keys: ["q", "words", "from", "to"], load: loadAsk }),
  settings: view({
    async load(s) {
      const id = s.company.id, co = s.company, role = s.user.role, db = await getDb(), admin = role === "Super admin";
      const [rentals, contractors, mails] = await Promise.all([getRentals(id, s.side), getContractors(id, s.side), admin ? db.messages.find({ companyId: id }, { sort: { at: -1, id: -1 }, limit: 12, without: ["body", "html", "attachments"] }) : []]);
      const on = co.fxChangedAt ? dayOrToday(local(co.fxChangedAt).date, today()) : null, box = mailbox();
      const edit: "all" | "rate" | "none" = role === "Super admin" || role === "Manager" ? "all" : role === "Finance" ? "rate" : "none";
      return {
        co: { name: co.name, field: co.field, fxRate: String(co.fxRate), agoMinimum: String(co.agoMinimum), warnDays: String(co.warnDays) },
        changed: on ? `Changed ${on === "Today" ? "today" : on} by ${co.fxChangedBy}` : null, edit, seeMoney: can(role, "Service charges", "View"),
        use: co.currencies.map((c) => ({ currency: c, rentals: rentals.filter((r) => !r.returnedOn && r.currency === c).length, contractors: contractors.filter((x) => x.currency === c).length, owed: contractors.filter((x) => x.currency === c).reduce((n, x) => n + x.balance, 0) })),
        ai: admin && aiThere() ? { on: co.aiOn, used: await usedThisMonth(id), most: monthLimit() } : null,
        works: admin ? { kind: co.kind, country: co.country, countLast: co.countLast, standbyDays: co.standbyDays, agoAllowed: co.agoAllowed, payDays: co.payDays, hidden: co.hidden as string[], letterhead: { address: co.letterhead.address ?? "", taxNo: co.letterhead.taxNo ?? "", bank: co.letterhead.bank ?? "" }, taxes: co.taxes } : null,
        closing: co.closeAskedAt?.toISOString() ?? null, second: !!(await db.users.one({ id: s.user.id }))?.second?.on,
        emails: emailsOf(s.user), connected: !!box,
        post: admin ? { from: box?.from ?? null, host: box?.host ?? null, recent: mails.map((m) => ({ id: m.id, to: m.to, subject: m.subject, status: m.status, error: m.error, at: m.at.toISOString() })) } : null,
      };
    },
  }),
  savings: view({ need: "Rentals", load: loadSavings }),
  equipment: view({ need: "Rentals", load: loadEquipment }),
  tickets: view({ need: "Job tickets", load: loadTickets }),
  quotes: view({ need: "Service charges", load: loadQuotes }),
  bill: view({ need: "Service charges", keys: ["id"], load: (s, q) => loadBill(s, q.id) }),
  requests: view({ need: "Requests", load: loadRequests }),
  budgets: view({ need: "Service charges", load: loadBudgets }),
  counts: view({ need: "Inventory", load: loadCounts }),
  labels: view({
    keys: ["kind"],
    async load(s, q) {
      const gear = q.kind === "equipment", url = appUrl();
      if (!can(s.user.role, gear ? "Rentals" : "Inventory", "View")) return null;
      const list = gear ? (await getEquipment(s.company.id)).filter((e) => !e.retiredAt).map((e) => ({ id: e.id, name: e.name, code: e.code, serial: e.serial, place: e.place })) : (await getStock(s.company.id)).map((x) => ({ id: x.id, name: x.name, code: x.code, serial: x.serial, place: s.sites.find((y) => y.id === x.siteId)?.name ?? "" }));
      return { gear, rows: list.slice(0, 1000).map((x) => ({ ...x, ...qr(`${url}/${gear ? "equipment" : "inventory"}?id=${x.id}`) })) };
    },
  }),
  billing: view({
    need: "Billing",
    async load(s) {
      const db = await getDb(), id = s.company.id, [{ plan, own, state, until, lockOn }, rows] = await Promise.all([standingOf(db, id), db.charges.find({ companyId: id, status: { $in: ["paid", "refunded", "failed"] } }, { sort: { id: -1 }, limit: 100 })]);
      const card = own?.card ?? null, works = !!card && keyOf(card.provider)?.live === card.live;
      return {
        state, until, lockOn, graceDays: plan.graceDays, trialDays: plan.trialDays, usual: { amount: plan.ngn, currency: "NGN" as const },
        ways: connected().map((p) => ({ provider: p, test: !keyOf(p)!.live, ...priceOf(plan, p) })),
        // Only its name leaves the server. The code we charge it with never does.
        card: card && works ? { name: card.name, next: priceOf(plan, card.provider, until ?? undefined) } : null,
        rows: rows.map((c) => ({ id: c.id, at: (c.paidAt ?? c.at).toISOString(), amount: c.amount, currency: c.currency, how: c.how, status: c.status, from: c.from, until: c.until, error: c.error, test: !c.live })),
      };
    },
  }),
  team: view({
    async load(s) {
      const all = can(s.user.role, "People and roles", "Full"), rows = await (await getDb()).users.find({ companyId: s.company.id }, { sort: { id: 1 } });
      return { rows: rows.filter((u) => all || u.status !== "removed").map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, siteId: u.siteId, status: u.status, lastActiveAt: u.lastActiveAt?.toISOString() ?? null, removedAt: u.removedAt?.toISOString() ?? null })) };
    },
  }),
};
export type ViewName = keyof typeof views;
export type ViewData<K extends ViewName> = NonNullable<Awaited<ReturnType<(typeof views)[K]["load"]>>>;
export type Seen<K extends ViewName> = { rev: number; data: ViewData<K> };

/** Reads one page's records, and which change they are up to. */
export async function readView<K extends ViewName>(s: Session, name: K, q: Ask): Promise<Seen<K> | null> {
  // The number is read first, so a change made meanwhile only means one more look, never one too few.
  const rev = (await (await getDb()).pulse.one({ id: s.company.id }))?.rev ?? 0;
  const data = (await views[name].load(s, q)) as ViewData<K> | null;
  return data && { rev, data };
}
export const only = (name: ViewName, q: Record<string, unknown>): Ask => Object.fromEntries((views[name].keys ?? []).flatMap((k) => (typeof q[k] === "string" ? [[k, q[k] as string]] : [])));
