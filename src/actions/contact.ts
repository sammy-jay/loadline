"use server";
import { getDb } from "@/db";
import { takeLetter } from "@/lib/contact";

export type ContactState = { error?: string; done?: string; values?: Record<string, string> };
export async function sendContact(_: ContactState, form: FormData): Promise<ContactState> {
  const values = Object.fromEntries(["name", "email", "company", "message"].map((k) => [k, String(form.get(k) ?? "")]));
  // Only a program fills in the hidden box. It gets the same answer and nothing is kept.
  if (form.get("website")) return { done: values.email };
  const out = await takeLetter(await getDb(), values);
  return "error" in out ? { error: out.error, values } : { done: out.from };
}
