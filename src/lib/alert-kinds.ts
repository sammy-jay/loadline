import type { EmailChoice, Role } from "@/db/schema";
import { can, type Section } from "./roles";

/** What someone can get an email about. */
export const ALERTS = {
  stock: { label: "Stock is low or has run out", need: "Inventory" },
  ago: { label: "AGO is close to its minimum, or a delivery was short", need: "AGO tracker" },
  rentals: { label: "A hire is about to end, or is past off-hire", need: "Rentals" },
  shared: { label: "Another company asks you to confirm something on a shared hire, or answers you", need: "Rentals" },
  money: { label: "An invoice is due soon or late, or a payment was recorded", need: "Service charges" },
  loads: { label: "A load sails, arrives or is late, or a delivery is overdue", need: "Backload" },
  papers: { label: "A certificate or permit is about to expire, or is missing", need: null },
  team: { label: "Someone joins or loses access, or keeps failing to sign in", need: "People and roles" },
} as const satisfies Record<string, { label: string; need: Section | null }>;
export type AlertKind = keyof typeof ALERTS;
export const ALERT_KINDS = Object.keys(ALERTS) as AlertKind[];

export const mayGet = (role: Role, kind: AlertKind) => { const { need } = ALERTS[kind]; return need === null || can(role, need, kind === "team" ? "Full" : "View"); };
const USUAL: Record<Role, AlertKind[]> = { "Super admin": ALERT_KINDS, Manager: ALERT_KINDS, Finance: ["money", "papers"], Materials: ["stock", "ago", "rentals", "shared", "loads", "papers"], Field: ["stock", "ago", "loads"], Viewer: [] };
/** What this person gets: their own choice, or what is usual for the role. Never more than the role may see. */
export function emailsOf(u: { role: Role; emails: EmailChoice | null }): EmailChoice {
  const own = u.emails ?? { on: USUAL[u.role], summary: u.role === "Super admin" || u.role === "Manager" ? "day" : "off", at: "07:00" };
  return { ...own, on: own.on.filter((k) => mayGet(u.role, k)) };
}
