import { z } from "zod";
import type { DB } from "@/db";
import { post } from "./mail";
import { tellOwners } from "./owner-room";

const line = (what: string, max: number) => z.string().trim().min(1, `Fill in ${what}`).max(max, `${what[0].toUpperCase()}${what.slice(1)} is too long`).transform((v) => v.replace(/[\r\n]+/g, " "));
const letter = z.object({
  name: line("your name", 80), email: z.email("That email address does not look right").trim().toLowerCase().max(200), company: z.string().trim().max(80).transform((v) => v.replace(/[\r\n]+/g, " ")), message: z.string().trim().min(1, "Write your question first").max(4000, "This message is too long. Keep it under 4,000 characters."),
});
/** How a message from the contact page is told apart from other emails without a company. */
export const LETTER = "Question from ";
const HOUR = 3600000, EACH = 3, ALL = 60;

/** Keeps a message from the contact page and emails it on. Limited, because anyone can send one. */
export async function takeLetter(db: DB, raw: Record<string, string>): Promise<{ error: string } | { from: string }> {
  const read = letter.safeParse(raw);
  if (!read.success) return { error: read.error.issues[0].message };
  const { name, email, company, message } = read.data;
  // Counted in the table that also limits sign-in tries, under keys no sign-in can use.
  const sent = (key: string) => db.signInAttempts.count({ email: key, at: { $gt: new Date(Date.now() - HOUR) } });
  const mine = `contact:${email}`, all = "contact:*";
  if ((await sent(mine)) >= EACH || (await sent(all)) >= ALL) return { error: "We have had several messages in the last hour. Try again a little later." };
  await db.signInAttempts.addAll([{ email: mine, at: new Date() }, { email: all, at: new Date() }]);
  const to = process.env.CONTACT_EMAIL ?? "";
  await post(db, [{ companyId: null, to: to || "Contact page", subject: `${LETTER}${name}`, replyTo: email, body: `${message}\n\n${name}${company ? `, ${company}` : ""}\n${email}` }]);
  await tellOwners(db).catch(() => {});
  return { from: email };
}
