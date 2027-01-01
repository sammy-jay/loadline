import type { ReportKey, Side } from "@/db/schema";

export const PARTS = {
  summary: { in: "Summary", out: "Summary" }, rentals: { in: "Hires and late days", out: "Hires and income" }, ago: { in: "AGO use" }, stock: { in: "Stock and low stock" }, backload: { in: "Backload and waste" },
  use: { out: "Equipment use" }, contractors: { in: "Contractor balances", out: "Client balances" }, ages: { in: "Bills by age", out: "Money owed by age" }, open: { out: "Not billed yet" }, ahead: { in: "What is ahead", out: "What is ahead" }, activity: { in: "Activity log", out: "Activity log" },
} satisfies Record<string, Partial<Record<Side, string>>>;
export type Part = keyof typeof PARTS;
/** The parts one side can have in a report, with what they are called there. */
export const partsOf = (side: Side) => (Object.entries(PARTS) as [Part, Partial<Record<Side, string>>][]).flatMap(([p, x]) => (x[side] ? [[p, x[side]] as [Part, string]] : []));

type About = { title: string; about: string; parts: Part[] };
/** A side that is not filled in does not have the report. */
const ALL: Record<ReportKey, Partial<Record<Side, About>>> = {
  monthly: {
    in: { title: "Monthly operations", about: "Hires, stock, AGO, backload and money on two pages", parts: ["summary", "rentals", "ago", "stock", "backload", "contractors"] },
    out: { title: "Monthly summary", about: "Hires, equipment use and money on two pages", parts: ["summary", "rentals", "use", "contractors", "open"] },
  },
  rentals: {
    in: { title: "Hires and late cost", about: "Every item on hire, days, cost and days past off-hire", parts: ["summary", "rentals"] },
    out: { title: "Hires and income", about: "Every item you have out, the days and what they come to", parts: ["summary", "rentals"] },
  },
  statement: {
    in: { title: "Contractor statement", about: "Certified, paid and owed for one contractor", parts: ["contractors"] },
    out: { title: "Client statement", about: "Invoiced, paid and owed for one client", parts: ["contractors"] },
  },
  money: {
    in: { title: "Bills by age", about: "What you owe, and how long it has been due", parts: ["ages"] },
    out: { title: "Money owed and not billed", about: "Unpaid invoices by age, and work that is on no invoice", parts: ["ages", "open"] },
  },
  use: { out: { title: "Equipment use", about: "Days earning, days idle and income for each item", parts: ["use"] } },
  ahead: {
    in: { title: "What is ahead", about: "The likely hire bill, and when stock and AGO run out", parts: ["ahead"] },
    out: { title: "What is ahead", about: "The likely income from hires this month and next", parts: ["ahead"] },
  },
  stock: { in: { title: "Stock and low stock", about: "What you hold at each site, and what to reorder", parts: ["stock"] } },
  ago: { in: { title: "AGO use by service", about: "What each service used every day, AGO received and tank checks", parts: ["ago"] } },
  backload: { in: { title: "Backload and waste", about: "Units returned, repaired and disposed of", parts: ["backload"] } },
};
export const REPORT_KEYS = Object.keys(ALL) as [ReportKey, ...ReportKey[]];
export const reportsOf = (side: Side) => REPORT_KEYS.filter((k) => ALL[k][side]);
/** What a report is called and holds on one side. */
export const reportOf = (k: ReportKey, side: Side): About => ALL[k][side] ?? ALL[k].in ?? ALL[k].out!;
