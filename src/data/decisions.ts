import type { IconName } from "@/components/icons";
import type { Session } from "@/lib/auth";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { daysBetween, weekday } from "@/lib/dates";
import { dueState, rentalState, stockState } from "@/lib/calc";
import { lateCost } from "@/lib/hire";
import { money, num, plural } from "@/lib/format";
import { tooMuch } from "@/lib/bills";
import { getAsks } from "./share";
import { contractState, findings, getBudgets, getChecks, getEquipment, getRequests, spending } from "./finder";
import { getAgo, getContractors, getFiles, getRentals, getStock, paperPill, papersToChase } from "./tables";

export type Decision = {
  key: string; icon: IconName; tone: "red" | "yellow"; title: string; who: string;
  pill: string; amount: string | null; act: string; modal?: string; id?: number; href?: string;
  /** Low stock and papers about to expire are on the Overview only. */
  alert: boolean;
};

/** Everything that is waiting for someone, worst first. */
export async function decisions(s: Session): Promise<Decision[]> {
  const on = today();
  const { company, user } = s;
  const see = (x: Parameters<typeof can>[1]) => can(user.role, x, "View");
  const [rentals, contractors, files, ago, stock] = await Promise.all([
    getRentals(company.id, s.side), getContractors(company.id, s.side), getFiles(company.id), getAgo(company.id, company.agoMinimum), getStock(company.id),
  ]);
  const red: Decision[] = [], yellow: Decision[] = [], early: Decision[] = [], ours = s.side === "in";

  // Another company is waiting for an answer, so that comes first.
  if (see("Rentals")) for (const a of await getAsks(company.id, company.kind)) red.push({ key: `share:${a.stepId}`, icon: "link", tone: "yellow", title: `${a.item.split(",")[0]}: ${a.text.charAt(0).toLowerCase()}${a.text.slice(1)}`, who: `${a.company} asks you to confirm`, pill: "To answer", amount: null, act: "Answer", modal: "answer", id: a.stepId, alert: true });

  if (see("Rentals")) for (const r of rentals) {
    const st = rentalState(r, on, company.warnDays);
    if (st.key !== "late") continue;
    red.push({
      key: `rental:${r.id}:late`, icon: "timer", tone: "red", title: `${r.name.split(",")[0]} past off-hire`, who: r.contractor, pill: st.label,
      amount: money(lateCost(r, on).cost, r.currency), act: ours ? "Request off-hire" : "Ask when it ends", modal: ours ? "off-hire" : "share-or-message", id: r.id, alert: true,
    });
  }
  if (see("Service charges")) for (const c of contractors) for (const i of c.invoices) {
    const d = dueState(i.balance, i.dueOn, on);
    if (d.key !== "late") continue;
    red.push({
      key: `invoice:${i.id}:late`, icon: "receipt", tone: "red", title: i.number ? `Invoice ${i.number} unpaid` : "Invoice unpaid", who: c.name, pill: `${plural(d.days, "day")} late`,
      amount: money(i.balance, c.currency), act: ours ? "Record payment" : "Send a reminder", modal: ours ? "payment" : "chase", id: i.id, alert: true,
    });
  }
  for (const p of papersToChase(files, on)) {
    const c = contractors.find((x) => x.id === p.file.contractorId);
    const pill = paperPill(p);
    (pill.tone === "red" ? red : yellow).push({
      key: `file:${p.file.id}:${p.state}`, icon: "file", tone: pill.tone, title: `${p.name} ${p.state}`, who: c?.name ?? p.file.belongsLabel, pill: pill.label, amount: null,
      act: c ? (ours ? "Open contractor" : "Open client") : "Open file", href: c ? `/contractors/${c.id}` : `/files/${p.file.id}`, alert: pill.tone === "red",
    });
  }
  if (ours) {
    if (see("Service charges")) {
      const spent = await spending(company.id, company.fxRate);
      for (const b of await getBudgets(company.id)) { const x = spent.get(b.id)!; if (!b.closedAt && x.pct >= 80) (x.pct >= 100 ? red : yellow).push({ key: `budget:${b.id}:${x.pct >= 100 ? 100 : 80}`, icon: "chart", tone: x.pct >= 100 ? "red" : "yellow", title: `Budget ${b.name} is ${x.pct >= 100 ? "used up" : "nearly used up"}`, who: `${money(x.spent, b.currency)} of ${money(b.amount, b.currency)}`, pill: `${x.pct}%`, amount: null, act: "Open budgets", href: `/budgets?id=${b.id}`, alert: true }); }
      const checks = await getChecks(company.id);
      for (const c of contractors) {
        for (const i of c.invoices) { const f = checks.get(i.id); if (f && i.balance > 0 && !i.dispute) red.push({ key: `check:${i.id}`, icon: "receipt", tone: "red", title: `Bill ${i.number ?? i.period} does not match your records`, who: c.name, pill: plural(f.length, "difference"), amount: money(tooMuch(f, i.amount), c.currency), act: "Check the bill", href: `/bills/${i.id}`, alert: true }); }
        const st = contractState(c, on);
        if (st.tone) (st.tone === "red" ? red : yellow).push({ key: `contract:${c.id}:${st.text}`, icon: "building", tone: st.tone, title: st.text, who: c.name, pill: "Contract", amount: null, act: ours ? "Open contractor" : "Open client", href: `/contractors/${c.id}`, alert: true });
      }
    }
    if (can(user.role, "Requests", "Full")) for (const q of await getRequests(company.id)) if (q.status === "open" && q.byId !== user.id) early.push({ key: `request:${q.id}`, icon: "plus", tone: "yellow", title: `${q.title} asked for`, who: `${q.by}, for ${s.sites.find((x) => x.id === q.siteId)?.name ?? ""}`, pill: "To approve", amount: money(q.cost, q.currency), act: "Decide", modal: "decide", id: q.id, alert: true });
  } else {
    for (const c of contractors) for (const i of c.invoices) if (see("Service charges") && i.dispute?.state === "open" && i.dispute.offer?.side === "in") red.push({ key: `dispute:${i.id}`, icon: "receipt", tone: "red", title: `Invoice ${i.number} is disputed`, who: c.name, pill: "To answer", amount: money(i.dispute.amount, c.currency), act: "Answer", href: `/bills/${i.id}`, alert: true });
    if (see("Service charges")) for (const t of (await findings(s)).slice(0, 5)) early.push({ key: t.key, icon: "receipt", tone: "yellow", title: t.title, who: t.who, pill: "Not billed", amount: money(t.amount, t.currency), act: t.act, modal: t.pop![0], id: t.pop![1], alert: false });
    for (const e of await getEquipment(company.id)) if (!e.retiredAt) for (const [what, day] of [["Certificate", e.certificateOn], ["Inspection", e.inspectDueOn], ["Service", e.serviceDueOn]] as const) { const left = day ? daysBetween(on, day) : 99; if (left <= 30) (left < 0 ? red : yellow).push({ key: `gear:${e.id}:${what}:${day}`, icon: "timer", tone: left < 0 ? "red" : "yellow", title: `${what} of ${e.name} ${left < 0 ? "is overdue" : "is due"}`, who: e.code, pill: left < 0 ? `${plural(-left, "day")} over` : plural(left, "day"), amount: null, act: "Open equipment", href: `/equipment?id=${e.id}`, alert: left < 0 }); }
  }
  if (ours && see("AGO tracker")) for (const a of ago) {
    if (a.minimumOn && daysBetween(on, a.minimumOn) <= 7) {
      const days = daysBetween(on, a.minimumOn);
      early.push({
        key: `ago:${a.site.id}:minimum:${a.minimumOn}`, icon: "fuel", tone: "yellow", title: days <= 0 ? "AGO is below its minimum" : "AGO reaches its minimum", who: a.site.name,
        pill: days <= 0 ? "Now" : plural(days, "day"), amount: null, act: "Record AGO in", modal: "ago-in", alert: true,
      });
    }
    for (const d of a.deliveries) if (d.status === "short") early.push({
      key: `ago:${d.id}:short`, icon: "fuel", tone: "yellow", title: `AGO ${num(d.short)} L short`, who: [d.supplier, d.waybill].filter(Boolean).join(", "),
      pill: daysBetween(d.on, on) < 7 ? `Since ${weekday(d.on)}` : plural(daysBetween(d.on, on), "day"), amount: null, act: "Query it", modal: "query", id: d.id, alert: true,
    });
  }
  if (ours && see("Inventory")) for (const site of s.sites) {
    const low = stock.filter((x) => x.siteId === site.id && stockState(x).key === "low");
    if (low.length) early.push({
      key: `stock:${site.id}:${low.map((x) => x.id).join("-")}`, icon: "box", tone: "yellow", title: `${plural(low.length, "material")} below minimum`, who: site.name, pill: "Low",
      amount: null, act: "Add stock", href: `/inventory?tab=low&site=${site.id}`, alert: false,
    });
  }
  return [...red, ...early, ...yellow];
}
