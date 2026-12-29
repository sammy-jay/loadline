import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getContractors, getRentals } from "@/data/tables";
import { can } from "@/lib/roles";
import { today } from "@/lib/clock";
import { dayOrToday, local } from "@/lib/dates";
import { Settings } from "./view";

export const metadata: Metadata = { title: "Settings" };
export default async function Page() {
  const s = await requireSession(), id = s.company.id, co = s.company;
  const [rentals, contractors] = await Promise.all([getRentals(id), getContractors(id)]);
  const role = s.user.role, on = co.fxChangedAt ? dayOrToday(local(co.fxChangedAt).date, today()) : null;
  return <Settings
    co={{ name: co.name, field: co.field, fxRate: String(co.fxRate), agoMinimum: String(co.agoMinimum), warnDays: String(co.warnDays) }}
    changed={on ? `Changed ${on === "Today" ? "today" : on} by ${co.fxChangedBy}` : null} edit={role === "Super admin" || role === "Manager" ? "all" : role === "Finance" ? "rate" : "none"} seeMoney={can(role, "Service charges", "View")}
    use={co.currencies.map((c) => ({ currency: c, rentals: rentals.filter((r) => !r.returnedOn && r.currency === c).length, contractors: contractors.filter((x) => x.currency === c).length, owed: contractors.filter((x) => x.currency === c).reduce((n, x) => n + x.balance, 0) }))} />;
}
