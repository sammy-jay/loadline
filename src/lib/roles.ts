import type { Role, Side } from "@/db/schema";
import { APP_NAME } from "./app";

export const ROLES: Role[] = ["Super admin", "Manager", "Finance", "Materials", "Field", "Viewer"];
export type Section = "Rentals" | "Service charges" | "Inventory" | "AGO tracker" | "Backload" | "Job tickets" | "Requests" | "People and roles" | "Billing";
export type Level = "None" | "View" | "Sign" | "Edit" | "Full";

export const ACCESS: Record<Section, Record<Role, Level>> = {
  "Rentals": { "Super admin": "Full", Manager: "Full", Finance: "View", Materials: "Edit", Field: "View", Viewer: "View" },
  "Service charges": { "Super admin": "Full", Manager: "Full", Finance: "Full", Materials: "View", Field: "None", Viewer: "View" },
  "Inventory": { "Super admin": "Full", Manager: "Full", Finance: "View", Materials: "Edit", Field: "Edit", Viewer: "View" },
  "AGO tracker": { "Super admin": "Full", Manager: "Full", Finance: "View", Materials: "Edit", Field: "Edit", Viewer: "View" },
  "Backload": { "Super admin": "Full", Manager: "Full", Finance: "None", Materials: "Edit", Field: "Sign", Viewer: "View" },
  "Job tickets": { "Super admin": "Full", Manager: "Full", Finance: "View", Materials: "Edit", Field: "Edit", Viewer: "View" },
  "Requests": { "Super admin": "Full", Manager: "Full", Finance: "View", Materials: "Edit", Field: "Edit", Viewer: "View" },
  "People and roles": { "Super admin": "Full", Manager: "None", Finance: "None", Materials: "None", Field: "None", Viewer: "None" },
  "Billing": { "Super admin": "Full", Manager: "None", Finance: "Full", Materials: "None", Field: "None", Viewer: "None" },
};
/** The most one person can approve, in whole dollars. */
export const APPROVAL: Record<Role, number | null> = { "Super admin": Infinity, Manager: 25000, Finance: 10000, Materials: null, Field: null, Viewer: null };

/** Areas only one kind of company has, and what each area is called on screen. */
const ONLY: Partial<Record<Section, Side>> = { Inventory: "in", "AGO tracker": "in", Backload: "in", Requests: "in", "Job tickets": "out" };
export const sectionsOf = (sides: Side[]) => (Object.keys(ACCESS) as Section[]).filter((s) => !ONLY[s] || sides.includes(ONLY[s]));
export const sectionName = (s: Section, side: Side) => (s === "Rentals" ? (side === "in" ? "Hires" : "Hires, equipment") : s === "Service charges" ? (side === "in" ? "Bills, budgets" : "Invoices, quotes") : s === "Billing" ? `${APP_NAME} billing` : s);

const RANK: Level[] = ["None", "View", "Sign", "Edit", "Full"];
export const can = (role: Role, section: Section, level: Level) => RANK.indexOf(ACCESS[section][role]) >= RANK.indexOf(level);
export const approvalLabel = (role: Role) => {
  const a = APPROVAL[role];
  return a === null ? "None" : a === Infinity ? "No limit" : `$${a.toLocaleString("en-US")}`;
};
