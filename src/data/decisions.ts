import type { IconName } from "@/components/icons";
import type { Session } from "@/lib/auth";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { daysBetween, weekday } from "@/lib/dates";
import { dueState, rentalState, stockState } from "@/lib/calc";
import { money, num, plural } from "@/lib/format";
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
    getRentals(company.id), getContractors(company.id), getFiles(company.id), getAgo(company.id, company.agoMinimum), getStock(company.id),
  ]);
  const red: Decision[] = [], yellow: Decision[] = [];

  if (see("Rentals")) for (const r of rentals) {
    const st = rentalState(r, on, company.warnDays);
    if (st.key !== "late") continue;
    red.push({
      key: `rental:${r.id}:late`, icon: "timer", tone: "red", title: `${r.name.split(",")[0]} past off-hire`, who: r.contractor, pill: st.label,
      amount: money(st.over * r.dayRate, r.currency), act: "Request off-hire", modal: "off-hire", id: r.id, alert: true,
    });
  }
  if (see("Service charges")) for (const c of contractors) for (const i of c.invoices) {
    const d = dueState(i.balance, i.dueOn, on);
    if (d.key !== "late") continue;
    red.push({
      key: `invoice:${i.id}:late`, icon: "receipt", tone: "red", title: i.number ? `Invoice ${i.number} unpaid` : "Invoice unpaid", who: c.name, pill: `${plural(d.days, "day")} late`,
      amount: money(i.balance, c.currency), act: "Record payment", modal: "payment", id: i.id, alert: true,
    });
  }
  for (const p of papersToChase(files, on)) {
    const c = contractors.find((x) => x.id === p.file.contractorId);
    const pill = paperPill(p);
    (pill.tone === "red" ? red : yellow).push({
      key: `file:${p.file.id}:${p.state}`, icon: "file", tone: pill.tone, title: `${p.name} ${p.state}`, who: c?.name ?? p.file.belongsLabel, pill: pill.label, amount: null,
      act: c ? "Open contractor" : "Open file", href: c ? `/contractors/${c.id}` : `/files/${p.file.id}`, alert: pill.tone === "red",
    });
  }
  const early: Decision[] = [];
  if (see("AGO tracker")) for (const a of ago) {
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
  if (see("Inventory")) for (const site of s.sites) {
    const low = stock.filter((x) => x.siteId === site.id && stockState(x).key === "low");
    if (low.length) early.push({
      key: `stock:${site.id}:${low.map((x) => x.id).join("-")}`, icon: "box", tone: "yellow", title: `${plural(low.length, "material")} below minimum`, who: site.name, pill: "Low",
      amount: null, act: "Add stock", href: `/inventory?tab=low&site=${site.id}`, alert: false,
    });
  }
  return [...red, ...early, ...yellow];
}
