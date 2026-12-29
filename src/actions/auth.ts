"use server";
import { AGO_SERVICES } from "@/lib/ago";
import { redirect } from "next/navigation";
import { and, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as t } from "@/db";
import type { Currency } from "@/db/schema";
import { checkPassword, hashPassword, newToken, tokenId } from "@/lib/passwords";
import { endSession, startSession } from "@/lib/auth";
import { appUrl, sendMail } from "@/lib/mail";
import { now } from "@/lib/clock";
import { firstWord } from "@/lib/format";

export type FormState = { error?: string; done?: string; values?: Record<string, string> };
const MINUTES = 15, TRIES = 5;
const get = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const password = z.string().min(10, "Use at least 10 characters for the password").max(200, "This password is too long");
const address = z.email("That email address does not look right").max(200);
/** Checked against when no account matches, so both answers take the same time. */
let decoy: Promise<string> | undefined;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = get(form, "email").toLowerCase(), word = String(form.get("password") ?? "");
  const values = { email };
  if (!email || !word) return { error: "Fill in your email and password", values };
  const db = await getDb();
  const recent = await db.select().from(t.signInAttempts).where(and(eq(t.signInAttempts.email, email), gt(t.signInAttempts.at, new Date(Date.now() - MINUTES * 60000))));
  if (recent.length >= TRIES) return { error: `Too many tries. Wait ${MINUTES} minutes, or choose a new password.`, values };
  const [user] = await db.select().from(t.users).where(eq(t.users.email, email));
  const right = await checkPassword(word, user?.passwordHash ?? (await (decoy ??= hashPassword(newToken()))));
  if (!user || !right || user.status !== "active") {
    await db.insert(t.signInAttempts).values({ email });
    // The third miss shows up in the activity log of the company the address belongs to.
    if (user && recent.length + 1 === 3) await db.insert(t.activity).values({
      companyId: user.companyId, at: now(), who: "Unknown", whoSub: email, title: "Three failed sign-ins", sub: user.status === "active" ? "The password was wrong" : "This account has no access",
      before: "None", after: user.status === "active" ? "Warned" : "Blocked", kind: "signin", area: "Team", tone: "red",
    });
    return { error: "The email or password is not right", values };
  }
  await db.delete(t.signInAttempts).where(eq(t.signInAttempts.email, email));
  await startSession(user.id, form.get("keep") === "on");
  redirect("/overview");
}
export async function signOut() { await endSession(); redirect("/sign-in"); }

export async function setUp(_: FormState, form: FormData): Promise<FormState> {
  const values = Object.fromEntries(["company", "field", "site", "name", "email"].map((k) => [k, get(form, k)]));
  const currencies = (["USD", "NGN"] as Currency[]).filter((c) => form.get(c) === "on");
  const missing = [["company", "the company name"], ["field", "the field or asset"], ["site", "the first site"], ["name", "your name"], ["email", "your work email"]].find(([k]) => !values[k]);
  if (missing) return { error: `Fill in ${missing[1]}`, values };
  const mail = address.safeParse(values.email.toLowerCase());
  if (!mail.success) return { error: mail.error.issues[0].message, values };
  const word = password.safeParse(form.get("password"));
  if (!word.success) return { error: word.error.issues[0].message, values };
  if (!currencies.length) return { error: "Pick at least one currency", values };
  const db = await getDb();
  const passwordHash = await hashPassword(word.data);
  const [taken] = await db.select().from(t.users).where(eq(t.users.email, mail.data));
  if (taken) return { error: "This email already has an account. Sign in instead.", values };
  const userId = await db.transaction(async (tx) => {
    const [co] = await tx.insert(t.companies).values({ name: values.company.slice(0, 80), field: values.field.slice(0, 80), currencies }).returning();
    await tx.insert(t.sites).values({ companyId: co.id, name: values.site.slice(0, 60), kind: "field", port: values.site.slice(0, 60) });
    await tx.insert(t.agoServices).values(AGO_SERVICES.map((name, sort) => ({ companyId: co.id, name, sort })));
    const [u] = await tx.insert(t.users).values({ companyId: co.id, name: values.name.slice(0, 80), email: mail.data, role: "Super admin", passwordHash }).returning();
    await tx.insert(t.activity).values({ companyId: co.id, at: now(), who: u.name, whoSub: u.role, title: `${co.name} set up`, sub: "Settings", short: `${co.name} set up`, after: "Active", kind: "added", area: "Settings", entity: "settings" });
    return u.id;
  });
  await startSession(userId, true);
  redirect("/overview");
}

export async function forgot(_: FormState, form: FormData): Promise<FormState> {
  const mail = address.safeParse(get(form, "email").toLowerCase());
  if (!mail.success) return { error: mail.error.issues[0].message, values: { email: get(form, "email") } };
  const db = await getDb();
  const [user] = await db.select().from(t.users).where(and(eq(t.users.email, mail.data), eq(t.users.status, "active")));
  if (user) {
    const token = newToken();
    await db.delete(t.tokens).where(and(eq(t.tokens.userId, user.id), eq(t.tokens.kind, "reset")));
    await db.insert(t.tokens).values({ id: tokenId(token), kind: "reset", userId: user.id, expiresAt: new Date(Date.now() + 3600000) });
    await sendMail(db, { companyId: user.companyId, to: `${user.name} <${user.email}>`, subject: "Choose a new Loadline password", body: `Hello ${firstWord(user.name)},\n\nChoose a new password here. The link works for one hour.\n${appUrl()}/reset/${token}\n\nIf you did not ask for this, you can ignore it.\n\nLoadline`, entity: "user", entityId: user.id });
  }
  return { done: "If this address has an account, a link is on its way. It works for one hour." };
}

export async function choosePassword(kind: "invite" | "reset", token: string, _: FormState, form: FormData): Promise<FormState> {
  const word = password.safeParse(form.get("password"));
  if (!word.success) return { error: word.error.issues[0].message };
  const db = await getDb();
  const passwordHash = await hashPassword(word.data);
  const userId = await db.transaction(async (tx) => {
    // Marking the link used first means it can only ever work once.
    const [row] = await tx.update(t.tokens).set({ usedAt: new Date() }).where(and(eq(t.tokens.id, tokenId(token)), eq(t.tokens.kind, kind), isNull(t.tokens.usedAt), gt(t.tokens.expiresAt, new Date()))).returning();
    if (!row) return null;
    const [user] = await tx.select().from(t.users).where(eq(t.users.id, row.userId));
    if (!user || user.status === "removed") return null;
    await tx.update(t.users).set({ passwordHash, status: "active" }).where(eq(t.users.id, user.id));
    await tx.delete(t.sessions).where(eq(t.sessions.userId, user.id));
    await tx.delete(t.signInAttempts).where(eq(t.signInAttempts.email, user.email));
    if (kind === "invite") await tx.insert(t.activity).values({ companyId: user.companyId, at: now(), who: user.name, whoSub: user.role, title: `${user.name} joined`, sub: "Team", short: `${user.name} joined`, before: "Invited", after: "Active", kind: "signin", area: "Team", entity: "user", entityId: user.id });
    return user.id;
  });
  if (!userId) return { error: "This link has expired or was already used. Ask for a new one." };
  await startSession(userId, true);
  redirect("/overview");
}
