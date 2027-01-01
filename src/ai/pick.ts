import { z } from "zod";
import { QUERIES, queriesOf, type QueryKey } from "@/data/ask";
import { Refuse } from "@/actions/engine";
import type { Session } from "@/lib/auth";
import { today } from "@/lib/clock";
import { weekday } from "@/lib/dates";
import { askAi } from "./run";

/** Finds the ready-made question that fits. Only questions this person may ask can come out of it. */
export async function pickQuery(s: Session, question: string): Promise<{ q: QueryKey; words: string; from: string; to: string }> {
  const list = queriesOf(s), on = today();
  if (!list.length) throw new Refuse("Your role cannot ask about these records", 403);
  const shape = z.object({ query: z.enum(["none", ...list] as [string, ...string[]]), words: z.string(), from: z.string(), to: z.string() });
  const r = await askAi(s, "ask", shape, {
    effort: "low", text: question,
    system: `You match a question about an equipment hire company's records to one of these fixed queries:\n${list.map((k) => `${k}: ${QUERIES[k].about}`).join("\n")}\nUse "none" when nothing fits. "words" holds only the item, company or place asked about, in one to three words, or an empty string. "from" and "to" are the first and last day asked about as YYYY-MM-DD, or empty strings when no period is named. Today is ${weekday(on)} ${on}. You do not answer the question yourself.`,
  });
  if (r.query === "none") throw new Refuse("There is no answer for that yet. Pick one of the questions below.");
  const day = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? d : "");
  return { q: r.query as QueryKey, words: r.words.trim().slice(0, 80), from: day(r.from), to: day(r.to) };
}
