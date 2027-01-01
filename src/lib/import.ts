import { APP_NAME } from "@/lib/app";
import type { ImportKind } from "@/db/schema";
import { closest } from "./calc";
import { parseDate, dMonth } from "./dates";
import { parseNumber } from "./format";

type Kind = "text" | "number" | "date" | "site" | "contractor" | "currency";
export type Field = { key: string; label: string; short: string; kind: Kind; required?: boolean; aliases: string[]; blank?: { problem: string; suggest: string } };

export const FIELDS: Record<ImportKind, Field[]> = {
  inventory: [
    { key: "name", label: "Material name", short: "Name", kind: "text", required: true, aliases: ["item description", "description", "item", "material", "material name", "name", "product"] },
    { key: "serial", label: "Serial or batch", short: "Serial", kind: "text", aliases: ["s/n", "sn", "serial", "serial no", "serial number", "serial or batch", "batch", "batch no", "lot"] },
    { key: "location", label: "Location", short: "Location", kind: "site", required: true, aliases: ["loc", "location", "site", "store", "warehouse", "yard", "where"] },
    { key: "onHand", label: "On hand", short: "Quantity", kind: "number", required: true, aliases: ["qty", "quantity", "on hand", "stock", "balance", "count", "qty on hand"] },
    { key: "minimum", label: "Minimum", short: "Minimum", kind: "number", aliases: ["min", "min lvl", "min level", "minimum", "minimum level", "reorder level"], blank: { problem: "No minimum level", suggest: "0" } },
    { key: "arrivedOn", label: "Arrived on", short: "Date", kind: "date", aliases: ["date in", "arrived", "arrived on", "date received", "received on", "date"] },
    { key: "unit", label: "Unit", short: "Unit", kind: "text", aliases: ["unit", "uom", "unit of measure"] },
  ],
  rentals: [
    { key: "name", label: "Equipment", short: "Equipment", kind: "text", required: true, aliases: ["equipment", "item", "description", "item description", "name"] },
    { key: "contractor", label: "Contractor", short: "Contractor", kind: "contractor", required: true, aliases: ["contractor", "vendor", "supplier", "owner", "company"] },
    { key: "serial", label: "Serial number", short: "Serial", kind: "text", required: true, aliases: ["s/n", "sn", "serial", "serial no", "serial number"] },
    { key: "waybill", label: "Waybill number", short: "Waybill", kind: "text", aliases: ["waybill", "waybill no", "waybill number", "wb"] },
    { key: "startOn", label: "On hire from", short: "Start date", kind: "date", required: true, aliases: ["on hire", "on hire from", "start", "start date", "from", "date on"] },
    { key: "endOn", label: "Planned off-hire", short: "Off-hire date", kind: "date", required: true, aliases: ["off hire", "off-hire", "planned off-hire", "end", "end date", "to", "date off"] },
    { key: "currency", label: "Billed in", short: "Currency", kind: "currency", required: true, aliases: ["currency", "billed in", "ccy"] },
    { key: "dayRate", label: "Day rate", short: "Day rate", kind: "number", required: true, aliases: ["rate", "day rate", "daily rate", "rate per day"] },
    { key: "location", label: "Site", short: "Site", kind: "site", aliases: ["site", "location", "loc"] },
  ],
  contractors: [
    { key: "name", label: "Contractor", short: "Name", kind: "text", required: true, aliases: ["contractor", "name", "company", "vendor", "supplier"] },
    { key: "service", label: "Service", short: "Service", kind: "text", required: true, aliases: ["service", "scope", "services", "description"] },
    { key: "contractNo", label: "Contract number", short: "Contract", kind: "text", required: true, aliases: ["contract", "contract no", "contract number", "contract ref"] },
    { key: "currency", label: "Billed in", short: "Currency", kind: "currency", required: true, aliases: ["currency", "billed in", "ccy"] },
    { key: "contractValue", label: "Contract value", short: "Contract value", kind: "number", aliases: ["value", "contract value", "contract sum", "amount"] },
    { key: "certified", label: "Certified", short: "Certified", kind: "number", aliases: ["certified", "certified to date", "invoiced"] },
    { key: "paid", label: "Paid", short: "Paid", kind: "number", aliases: ["paid", "paid to date", "payments"] },
    { key: "dueOn", label: "Balance due on", short: "Due date", kind: "date", aliases: ["due", "due on", "due date", "balance due on"] },
    { key: "contactName", label: "Contact person", short: "Contact", kind: "text", aliases: ["contact", "contact person", "contact name"] },
    { key: "contactEmail", label: "Contact email", short: "Email", kind: "text", aliases: ["email", "contact email", "e-mail"] },
  ],
};
export const KINDS: Record<ImportKind, { title: string; about: string; one: string; many: string; home: string }> = {
  inventory: { title: "Inventory", about: "Materials, serial numbers, quantities and minimums", one: "stock record", many: "stock records", home: "/inventory" },
  rentals: { title: "Hires", about: "Equipment on hire, dates, rates and currency", one: "hire", many: "hires", home: "/rentals" },
  contractors: { title: "Contractors", about: "Names, contracts and balances", one: "contractor", many: "contractors", home: "/contractors" },
};

const plain = (s: string) => s.toLowerCase().replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
/** Finds the field for each column by its name. Each field is used once. */
export function matchColumns(kind: ImportKind, columns: string[], remembered: Record<string, string> = {}) {
  const used = new Set<string>();
  return columns.map((c) => {
    const known = remembered[plain(c)];
    const f = known !== undefined ? known : FIELDS[kind].find((x) => x.aliases.includes(plain(c)) && !used.has(x.key))?.key ?? "";
    if (f && used.has(f)) return "";
    if (f) used.add(f);
    return f;
  });
}
export const columnKey = plain;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];
export type Problem = { field: string; short: string; kind: Kind; problem: string; shown: string; suggest: string | null; start: string };
export type Checked = { row: number; item: string; state: "ready" | "fix" | "exists"; problem: Problem | null; values: Record<string, string | number | null>; existingId: number | null; detail: string };
export type World = { sites: { id: number; name: string }[]; contractors: { id: number; name: string }[]; existing: { id: number; key: string }[]; order: "dmy" | "mdy" | "ymd" };
export const NEW_PLACE = "+";

/** Reads every row the same way the import will. Nothing is guessed without being shown. */
export function checkRows(kind: ImportKind, rows: string[][], mapping: string[], fixes: Record<string, Record<string, string>>, world: World): Checked[] {
  const fields = FIELDS[kind];
  const at = (key: string) => mapping.indexOf(key);
  const idKey = kind === "contractors" ? "contractNo" : "serial";
  const idOf = (r: string[], row: number) => (fixes[row]?.[idKey] ?? (at(idKey) >= 0 ? r[at(idKey)] ?? "" : "")).trim().toLowerCase();
  const seen = new Map<string, number[]>();
  rows.forEach((r, n) => { const k = idOf(r, n + 2); if (k) seen.set(k, [...(seen.get(k) ?? []), n + 2]); });

  return rows.map((r, n) => {
    const row = n + 2;
    const values: Checked["values"] = {};
    let problem: Problem | null = null;
    const stop = (f: Field, text: string, shown: string, suggest: string | null, start = suggest ?? "") => { problem ??= { field: f.key, short: f.short, kind: f.kind, problem: text, shown: shown || "Blank", suggest, start }; };
    for (const f of fields) {
      const raw = (at(f.key) >= 0 ? r[at(f.key)] ?? "" : "").trim();
      const v = (fixes[row]?.[f.key] ?? raw).trim();
      const fixed = fixes[row]?.[f.key] !== undefined;
      if (!v) {
        values[f.key] = null;
        if (f.required) stop(f, at(f.key) < 0 ? `No column holds the ${f.short.toLowerCase()}` : `${f.short} is blank`, "", null);
        else if (f.blank && at(f.key) >= 0) stop(f, f.blank.problem, "", f.blank.suggest);
        continue;
      }
      if (f.kind === "text") values[f.key] = v;
      else if (f.kind === "number") {
        const x = parseNumber(v);
        if (x === null) { const w = WORDS.indexOf(v.toLowerCase()); stop(f, `${f.short} must be a number`, raw, w >= 0 ? String(w) : null); }
        else if (x < 0) stop(f, `${f.short} is below zero`, raw, null);
        else values[f.key] = x;
      } else if (f.kind === "date") {
        const d = parseDate(v, fixed ? "dmy" : world.order);
        if (!d) stop(f, dateProblem(v, world.order), raw, null); else values[f.key] = d;
      } else if (f.kind === "site") {
        const s = world.sites.find((x) => x.name.toLowerCase() === v.toLowerCase());
        if (s) values[f.key] = s.name;
        else if (v === NEW_PLACE) values[f.key] = `${NEW_PLACE}${raw}`;
        else stop(f, `This ${f.short.toLowerCase()} does not exist`, raw, closest(v, world.sites.map((x) => x.name)));
      } else if (f.kind === "contractor") {
        const c = world.contractors.find((x) => x.name.toLowerCase() === v.toLowerCase());
        if (c) values[f.key] = c.name; else stop(f, `This contractor is not in ${APP_NAME}`, raw, closest(v, world.contractors.map((x) => x.name)));
      } else {
        const x = /^(usd|us dollars?|dollars?|\$)$/i.test(v) ? "USD" : /^(ngn|naira|nigerian naira|₦|n)$/i.test(v) ? "NGN" : null;
        if (x) values[f.key] = x; else stop(f, "Currency must be dollars or naira", raw, null);
      }
    }
    const same = seen.get(idOf(r, row)) ?? [];
    if (same.length > 1 && same[0] === row) { const f = fields.find((x) => x.key === idKey)!; stop(f, `${kind === "contractors" ? "Contract number" : "Serial number"} is used twice, on rows ${same.slice(0, -1).join(", ")} and ${same.at(-1)}`, idOf(r, row).toUpperCase(), null, idOf(r, row).toUpperCase()); }
    if (kind === "rentals" && values.startOn && values.endOn && values.endOn < values.startOn) stop(fields.find((x) => x.key === "endOn")!, "Off-hire is before the start date", r[at("endOn")], null);
    const known = world.existing.find((x) => x.key && x.key.toLowerCase() === idOf(r, row));
    return { row, item: String(values.name ?? "No name"), state: problem ? "fix" : known ? "exists" : "ready", problem, values, existingId: known?.id ?? null, detail: detail(kind, values) };
  });
}
function dateProblem(v: string, order: World["order"]) {
  const hit = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (hit) {
    const [n, m] = order === "mdy" ? [+hit[2], +hit[1]] : [+hit[1], +hit[2]];
    if (m >= 1 && m <= 12 && n <= 31 && n > 0) return `${n} ${dMonth(`2026-${String(m).padStart(2, "0")}-01`).split(" ")[1]} is not a real date`;
  }
  return "This is not a date";
}
const detail = (kind: ImportKind, v: Checked["values"]) =>
  kind === "inventory" ? [v.serial, v.location, v.onHand !== null && v.onHand !== undefined ? `${v.onHand} on hand` : null].filter(Boolean).join(", ")
    : kind === "rentals" ? [v.serial, v.contractor, v.startOn].filter(Boolean).join(", ") : [v.contractNo, v.service].filter(Boolean).join(", ");
