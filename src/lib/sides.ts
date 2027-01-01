import type { CompanyKind, Role, Side } from "@/db/schema";

/** Everything that differs between an operator and a service company, in one place. Pages ask here instead of deciding for themselves. */
export const sidesOf = (kind: CompanyKind): Side[] => (kind === "both" ? ["in", "out"] : kind === "service" ? ["out"] : ["in"]);
export const sideOf = (kind: CompanyKind, picked: Side): Side => (kind === "both" ? picked : sidesOf(kind)[0]);
export const other = (s: Side): Side => (s === "in" ? "out" : "in");

export const KINDS: Record<CompanyKind, { title: string; say: string }> = {
  operator: { title: "We run oil and gas fields", say: "You hire equipment and services, and pay for them." },
  service: { title: "We provide equipment or services", say: "You hire out equipment or do jobs, and send invoices." },
  both: { title: "We do both", say: "You get both sides, with a switch between them." },
};

const WORDS = {
  in: { side: "Operator", party: "Contractor", parties: "Contractors", bill: "Bill", bills: "Bills", owed: "Owed", find: "You could save", found: "Saved so far", ask: "Request off-hire" },
  out: { side: "Service company", party: "Client", parties: "Clients", bill: "Invoice", bills: "Invoices", owed: "Owed to you", find: "You could bill", found: "Billed so far", ask: "Propose the off-hire date" },
} satisfies Record<Side, Record<string, string>>;
export const words = (s: Side) => WORDS[s];

/** The same six roles, called what each kind of company calls them. */
export const roleName = (role: Role, side: Side) => (side === "in" ? { Materials: "Materials", Field: "Site staff" } : { Materials: "Equipment", Field: "Field staff" })[role as "Materials" | "Field"] ?? role;

/** Pages that can be there or not. A page that is off is only hidden, its records stay. */
export const PAGES = {
  rentals: { label: "Hires", sides: ["in", "out"] }, inventory: { label: "Inventory", sides: ["in"] }, ago: { label: "AGO tracker", sides: ["in"] }, backload: { label: "Backload", sides: ["in"] },
  requests: { label: "Requests", sides: ["in"] }, budgets: { label: "Budgets", sides: ["in"] },
  equipment: { label: "Equipment", sides: ["out"] }, tickets: { label: "Job tickets", sides: ["out"] }, quotes: { label: "Quotes", sides: ["out"] },
} satisfies Record<string, { label: string; sides: Side[] }>;
export type PageKey = keyof typeof PAGES;

type Question = { key: string; ask: string; options?: string[]; many?: true; hold?: string };
/** Asked once, when a company signs up. They decide which pages are there on the first day. */
export const QUESTIONS: Record<Side, Question[]> = {
  in: [
    { key: "where", ask: "Where do you work?", options: ["Onshore", "Offshore", "Both"] },
    { key: "sites", ask: "How many sites do you have?", options: ["1", "2 to 5", "6 to 20", "More than 20"] },
    { key: "ago", ask: "Do you track AGO?", options: ["Yes", "No"] },
    { key: "backload", ask: "Do you send items back by boat or truck?", options: ["By boat", "By truck", "Both", "No"] },
    { key: "hiresFrom", ask: "Who do you hire from most?", hold: "Optional" },
  ],
  out: [
    { key: "provides", ask: "What do you provide?", options: ["Equipment", "Crew", "Transport", "AGO", "Other"], many: true },
    { key: "items", ask: "About how many items do you hire out?", options: ["None", "1 to 20", "21 to 100", "More than 100"] },
    { key: "bills", ask: "How do you bill?", options: ["By day", "By job", "Both"] },
    { key: "invoicer", ask: "Who sends your invoices?", hold: "Optional" },
    { key: "clients", ask: "Who are your main clients?", hold: "Optional" },
  ],
};
/** Pages that start out hidden, going by the answers. They can be switched on in Settings. */
export function hiddenBy(kind: CompanyKind, a: Record<string, string>): PageKey[] {
  const off: PageKey[] = [];
  if (sidesOf(kind).includes("in")) { if (a.ago === "No") off.push("ago"); if (a.backload === "No") off.push("backload"); }
  if (sidesOf(kind).includes("out")) { if (a.items === "None") off.push("equipment"); if (a.bills === "By day") off.push("tickets"); }
  return off;
}
export const hasPage = (c: { kind: CompanyKind; hidden: string[] }, side: Side, page: PageKey) => (PAGES[page].sides as Side[]).includes(side) && !c.hidden.includes(page);
