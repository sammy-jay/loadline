import type { ReportKey } from "@/db/schema";

export const REPORTS: Record<ReportKey, { title: string; about: string; parts: Part[]; money: boolean }> = {
  monthly: { title: "Monthly operations", about: "Rentals, stock, AGO, backload and money on two pages", parts: ["summary", "rentals", "ago", "stock", "backload", "contractors"], money: true },
  rentals: { title: "Rentals and overrun cost", about: "Every item on hire, days, cost and days past off-hire", parts: ["summary", "rentals"], money: true },
  statement: { title: "Contractor statement", about: "Certified, paid and owed for one contractor", parts: ["contractors"], money: true },
  stock: { title: "Stock and low stock", about: "What you hold at each site, and what to reorder", parts: ["stock"], money: false },
  ago: { title: "AGO use by service", about: "What each service used every day, AGO received and tank checks", parts: ["ago"], money: false },
  backload: { title: "Backload and waste", about: "Units returned, repaired and disposed of", parts: ["backload"], money: false },
};
export const PARTS = { summary: "Summary", rentals: "Rentals and overruns", ago: "AGO use", stock: "Stock and low stock", backload: "Backload and waste", contractors: "Contractor balances", activity: "Activity log" } as const;
export type Part = keyof typeof PARTS;
export const REPORT_KEYS = Object.keys(REPORTS) as ReportKey[];
