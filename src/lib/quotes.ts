import type { QuoteLine, Tax } from "@/db/schema";
import { addTaxes } from "./bills";

export const lineTotal = (l: Pick<QuoteLine, "days" | "dayRate" | "quantity">) => l.days * l.dayRate * l.quantity;
export const quoteTotal = (q: { lines: QuoteLine[]; taxes: Tax[] }) => addTaxes(q.lines.reduce((n, l) => n + lineTotal(l), 0), q.taxes);
