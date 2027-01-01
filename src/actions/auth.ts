"use server";
import { APP_NAME } from "@/lib/app";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getDb } from "@/db";
import type { CompanyKind, Currency } from "@/db/schema";
import { checkPassword, hashPassword, newToken, tokenId } from "@/lib/passwords";
import { endSession, pausedText, startSession } from "@/lib/auth";
import { after } from "next/server";
import { appUrl, deliver, mailbox, post } from "@/lib/mail";
import { touch } from "@/actions/engine";
import { newCompany } from "@/actions/new-company";
import { now } from "@/lib/clock";
import { firstWord } from "@/lib/format";
import { askToConfirm } from "@/lib/confirm";
import { allow } from "@/lib/limits";
import { passSecond } from "@/lib/second";
import { QUESTIONS, sidesOf } from "@/lib/sides";
import { readKey } from "@/share/company";

export type FormState = { error?: string; done?: string; values?: Record<string, string>; /** Set while the second step is still to come. */ ticket?: string };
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
  const recent = await db.signInAttempts.find({ email, at: { $gt: new Date(Date.now() - MINUTES * 60000) } });
  if (recent.length >= TRIES) return { error: `Too many tries. Wait ${MINUTES} minutes, or choose a new password.`, values };
  const user = await db.users.one({ email });
  const right = await checkPassword(word, user?.passwordHash ?? (await (decoy ??= hashPassword(newToken()))));
  if (!user || !right || user.status !== "active") {
    await db.signInAttempts.add({ email, at: new Date() });
    // The third miss shows up in the activity log of the company the address belongs to.
    if (user && recent.length + 1 === 3) await db.transaction(async (tx) => {
      const rev = await touch(tx, user.companyId, { by: null, who: APP_NAME });
      await tx.activity.add({
        companyId: user.companyId, at: now(), who: "Unknown", whoSub: email, title: "Three failed sign-ins", sub: user.status === "active" ? "The password was wrong" : "This account has no access",
        before: "None", after: user.status === "active" ? "Warned" : "Blocked", kind: "signin", area: "Team", tone: "red",
      });
      await tx.alerts.add({ companyId: user.companyId, key: `event:${rev}:0`, kind: "team", title: `Three failed sign-ins for ${user.name}`, sub: user.status === "active" ? "The password was wrong each time. If it was not them, they should choose a new one." : "This account has no access any more.", href: "/activity?kind=signin", tone: "red", event: true, by: null, at: new Date() });
    });
    return { error: "The email or password is not right", values };
  }
  await db.signInAttempts.remove({ email });
  // Said only after the right password, so nobody else learns it.
  const company = await db.companies.one({ id: user.companyId });
  if (company?.pausedAt) return { error: pausedText(company), values };
  if (user.second?.on) {
    const ticket = newToken();
    await db.tokens.remove({ userId: user.id, kind: "second" });
    await db.tokens.add({ id: tokenId(ticket), kind: "second", userId: user.id, expiresAt: new Date(Date.now() + 600000) });
    return { ticket, values };
  }
  await startSession(user.id, form.get("keep") === "on");
  redirect(next(form));
}
/** Only ever an address of our own that somebody was on their way to. */
const next = (form: FormData) => { const to = get(form, "next"); return /^\/(hire)\/[\w-]{20,100}$/.test(to) ? to : "/overview"; };
/** The code after the password. */
export async function signInCode(ticket: string, _: FormState, form: FormData): Promise<FormState> {
  const db = await getDb(), held = await db.tokens.one({ id: tokenId(ticket), kind: "second", usedAt: null, expiresAt: { $gt: new Date() } }), again = { error: "That took too long. Sign in again." };
  if (!held) return again;
  try { await allow(db, `code:${held.userId}`, 8, 15); } catch (e) { return { error: (e as Error).message, ticket }; }
  const ok = await db.transaction(async (tx) => {
    const user = await tx.users.one({ id: held.userId, status: "active" });
    if (!user || !(await passSecond(tx, user, get(form, "code")))) return false;
    return !!(await tx.tokens.take({ id: held.id, usedAt: null }, { usedAt: new Date() }));
  });
  if (!ok) return { error: "This code is not right", ticket };
  await startSession(held.userId, form.get("keep") === "on");
  redirect(next(form));
}
export async function signOut() { await endSession(); redirect("/sign-in"); }

export async function setUp(_: FormState, form: FormData): Promise<FormState> {
  const kind = (["operator", "service", "both"] as CompanyKind[]).find((k) => k === form.get("kind")) ?? "operator", runs = kind !== "service", from = get(form, "from");
  const values = Object.fromEntries(["company", "field", "site", "name", "email", "country"].map((k) => [k, get(form, k)]));
  // A service company has a base, not a field.
  if (!runs) values.field = values.site;
  const answers = Object.fromEntries(sidesOf(kind).flatMap((s) => QUESTIONS[s]).map((x) => [x.key, x.many ? form.getAll(x.key).map(String).join(", ") : get(form, x.key)]).filter(([, v]) => v).map(([k, v]) => [k, v.slice(0, 200)]));
  const currencies = (["USD", "NGN"] as Currency[]).filter((c) => form.get(c) === "on");
  const missing = [["company", "the company name"], ["field", "the field or asset"], ["site", runs ? "the first site" : "your base"], ["name", "your name"], ["email", "your work email"]].find(([k]) => !values[k]);
  if (missing) return { error: `Fill in ${missing[1]}`, values };
  const mail = address.safeParse(values.email.toLowerCase());
  if (!mail.success) return { error: mail.error.issues[0].message, values };
  const word = password.safeParse(form.get("password"));
  if (!word.success) return { error: word.error.issues[0].message, values };
  if (!currencies.length) return { error: "Pick at least one currency", values };
  const db = await getDb();
  const passwordHash = await hashPassword(word.data);
  const taken = await db.users.one({ email: mail.data });
  if (taken) return { error: "This email already has an account. Sign in instead.", values };
  // Who comes from a link in our own email has shown already that the address is theirs.
  const key = from ? await readKey(db, from) : null, known = key?.key.email.toLowerCase() === mail.data, box = !!mailbox();
  const userId = await db.transaction(async (tx) => {
    const { co, user } = await newCompany(tx, { name: values.company, field: values.field, site: values.site, currencies, kind, country: values.country.slice(0, 60) || undefined, answers }, { name: values.name, email: mail.data, passwordHash, confirm: box && !known });
    if (box && !known) await askToConfirm(tx, user, co.id);
    return user.id;
  });
  after(async () => void (await deliver(db)));
  await startSession(userId, true);
  redirect(key ? `/hire/${from}` : "/overview");
}

/** The button on the page behind the link. A program that only opens links for a mailbox confirms nothing. */
export async function confirmEmail(token: string): Promise<FormState> {
  const db = await getDb(), row = await db.tokens.take({ id: tokenId(token), kind: "verify", usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() });
  const user = row && (await db.users.one({ id: row.userId }));
  if (!user) return { error: "This link has expired or was already used. Send a new one from inside the app." };
  await db.transaction(async (tx) => { await tx.users.set({ id: user.id }, { verifiedAt: new Date() }); await touch(tx, user.companyId, { by: null, who: user.name, entity: "user", entityId: user.id }); });
  return { done: user.email };
}

export async function forgot(_: FormState, form: FormData): Promise<FormState> {
  const mail = address.safeParse(get(form, "email").toLowerCase());
  if (!mail.success) return { error: mail.error.issues[0].message, values: { email: get(form, "email") } };
  const db = await getDb();
  const user = await db.users.one({ email: mail.data, status: "active" });
  if (user) {
    const token = newToken();
    await db.tokens.remove({ userId: user.id, kind: "reset" });
    await db.tokens.add({ id: tokenId(token), kind: "reset", userId: user.id, expiresAt: new Date(Date.now() + 3600000) });
    await post(db, [{ companyId: user.companyId, to: `${user.name} <${user.email}>`, subject: `Choose a new ${APP_NAME} password`, body: `Hello ${firstWord(user.name)},\n\nChoose a new password here. The link works for one hour.\n${appUrl()}/reset/${token}\n\nIf you did not ask for this, you can ignore it.\n\n${APP_NAME}`, entity: "user", entityId: user.id }]);
    after(async () => void (await deliver(db)));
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
    const row = await tx.tokens.take({ id: tokenId(token), kind, usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() });
    if (!row) return null;
    const user = await tx.users.one({ id: row.userId });
    if (!user || user.status === "removed") return null;
    await tx.users.set({ id: user.id }, { passwordHash, status: "active", ...(user.verifiedAt ? {} : { verifiedAt: new Date() }) });
    await tx.sessions.remove({ userId: user.id });
    await tx.signInAttempts.remove({ email: user.email });
    if (kind === "invite") {
      const rev = await touch(tx, user.companyId, { by: user.id, who: user.name, entity: "user", entityId: user.id });
      await tx.alerts.add({ companyId: user.companyId, key: `event:${rev}:0`, kind: "team", title: `${user.name} joined`, sub: `${user.role}, ${user.email}`, href: "/team", tone: "blue", event: true, by: user.id, at: new Date() });
      await tx.activity.add({ companyId: user.companyId, at: now(), who: user.name, whoSub: user.role, title: `${user.name} joined`, sub: "Team", short: `${user.name} joined`, before: "Invited", after: "Active", kind: "signin", area: "Team", entity: "user", entityId: user.id });
    }
    return user.id;
  });
  if (!userId) return { error: "This link has expired or was already used. Ask for a new one." };
  // A new password does not take the place of the second step.
  if ((await db.users.one({ id: userId }))?.second?.on) redirect("/sign-in");
  await startSession(userId, true);
  redirect("/overview");
}
