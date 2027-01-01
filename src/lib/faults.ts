import { createHash } from "node:crypto";
import { getDb } from "@/db";

/** Names, addresses, numbers and links are taken out, so what is kept says what broke and never for whom. */
export const scrub = (s: string) => s.replace(/mongodb(\+srv)?:\/\/\S+/gi, "[address]").replace(/https?:\/\/\S+/gi, "[link]").replace(/[\w.+-]+@[\w.-]+/g, "[email]").replace(/"[^"]*"|'[^']*'|`[^`]*`/g, "[text]").replace(/\b[A-Za-z0-9_-]{24,}\b/g, "[key]").replace(/\d+/g, "#").slice(0, 400);
/** Writes down that something broke. The same fault is counted, not repeated. */
export async function fault(where: string, e: unknown) {
  console.error(`${where} failed`, e);
  try {
    const err = e instanceof Error ? e : new Error(String(e)), line = err.stack?.split("\n").find((l) => /\bat\b/.test(l) && !l.includes("node_modules"))?.trim() ?? "";
    const what = scrub(`${err.name}: ${err.message}`), spot = scrub(line.replace(/\(.*[\\/]/, "(")), key = createHash("sha256").update(`${where}|${what}|${spot}`).digest("hex").slice(0, 32);
    await (await getDb()).faults.put({ key }, { at: new Date(), where: where.slice(0, 120), what: `${what}${spot ? `, ${spot}` : ""}` }, { n: 1 });
  } catch (x) { console.error("The fault could not be written down", x); }
}
