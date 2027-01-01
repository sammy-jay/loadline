"use server";
import { redirect } from "next/navigation";
import { run } from "@/actions";
import { Refuse } from "@/actions/refuse";
import { getSession } from "@/lib/auth";
import { parseDate } from "@/lib/dates";
import { answerAsGuest, answerQuote, declineLink } from "@/share/guest";

export type LinkState = { error?: string; done?: string; values?: Record<string, string> };
const get = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** What a person gets to read when something is not allowed. Anything else stays with us. */
const said = (e: unknown) => { if (e instanceof Refuse) return e.message; throw e; };

/** Yes, no or another date, from someone without an account. */
export async function answerLink(token: string, stepId: number, _: LinkState, form: FormData): Promise<LinkState> {
  const values = Object.fromEntries(["name", "reason", "from", "say"].map((k) => [k, get(form, k)])), from = values.say === "date" ? parseDate(values.from) : null;
  if (values.say === "date" && !from) return { error: "Write the date as 28 December 2026", values };
  try { await answerAsGuest(token, { stepId, agree: values.say === "yes", name: values.name, reason: values.reason, from }); } catch (e) { return { error: said(e), values }; }
  return { done: values.say === "yes" ? "Agreed. Both companies now have the same record." : "Your answer is with them now." };
}
export async function refuseLink(token: string): Promise<LinkState> {
  try { await declineLink(token); } catch (e) { return { error: said(e) }; }
  return { done: "We told them." };
}
export async function decideQuote(token: string, _: LinkState, form: FormData): Promise<LinkState> {
  const values = { name: get(form, "name"), reason: get(form, "reason") }, accept = get(form, "say") === "yes";
  try { await answerQuote(token, { accept, ...values }); } catch (e) { return { error: said(e), values }; }
  return { done: accept ? "Accepted. They will be in touch." : "We told them." };
}
/** A signed-in super admin or manager ties the two accounts together. */
export async function acceptInvite(token: string, _: LinkState, form: FormData): Promise<LinkState> {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  let party: number;
  try { party = ((await run(s, "link.accept", { token, partyId: Number(get(form, "party")) || null })) as { result: { partyId: number } }).result.partyId; } catch (e) { return { error: said(e) }; }
  redirect(`/contractors/${party}`);
}
