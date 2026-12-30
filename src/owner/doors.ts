"use server";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import type { FormState } from "@/actions/auth";
import { getDb } from "@/db";
import { now } from "@/lib/clock";
import { appUrl, deliver, mailbox, post } from "@/lib/mail";
import { tellOwners } from "@/lib/owner-room";
import { checkPassword, hashPassword, newToken, tokenId } from "@/lib/passwords";
import { endOwner, readLink, startOwner } from "./auth";

const MINUTES = 15, TRIES = 5;
const get = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
/** Checked against when no account matches, so both answers take the same time. */
let decoy: Promise<string> | undefined;

export async function ownerSignIn(_: FormState, form: FormData): Promise<FormState> {
  const email = get(form, "email").toLowerCase(), word = String(form.get("password") ?? ""), values = { email };
  if (!email || !word) return { error: "Fill in your email and password", values };
  // Counted apart from company sign-ins, under a key no address can have.
  const db = await getDb(), key = `owner:${email}`;
  if ((await db.signInAttempts.count({ email: key, at: { $gt: new Date(Date.now() - MINUTES * 60000) } })) >= TRIES) return { error: `Too many tries. Wait ${MINUTES} minutes, or choose a new password.`, values };
  const owner = await db.owners.one({ email }), right = await checkPassword(word, owner?.passwordHash ?? (await (decoy ??= hashPassword(newToken()))));
  if (!owner || !right) {
    await db.signInAttempts.add({ email: key, at: new Date() });
    return { error: "The email or password is not right", values };
  }
  await db.signInAttempts.remove({ email: key });
  await startOwner(owner.id, form.get("keep") === "on");
  redirect("/owner");
}
export async function ownerSignOut() { await endOwner(); redirect("/owner/sign-in"); }

export async function ownerForgot(_: FormState, form: FormData): Promise<FormState> {
  const email = get(form, "email").toLowerCase();
  if (!z.email().safeParse(email).success) return { error: "That email address does not look right", values: { email } };
  if (!mailbox()) return { error: "No mailbox is connected, so no link can be sent. Use the command below on the server.", values: { email } };
  const db = await getDb(), key = `owner-forgot:${email}`;
  if ((await db.signInAttempts.count({ email: key, at: { $gt: new Date(Date.now() - 3600000) } })) < 3) {
    await db.signInAttempts.add({ email: key, at: new Date() });
    const owner = await db.owners.one({ email });
    if (owner) {
      const token = newToken();
      await db.ownerLinks.add({ id: tokenId(token), ownerId: owner.id, name: owner.name, email, expiresAt: new Date(Date.now() + 3600000) });
      await post(db, [{ companyId: null, to: `${owner.name} <${email}>`, subject: "Choose a new password for your owner account", body: `Choose a new password here. The link works for one hour.\n${appUrl()}/owner/start/${token}\n\nIf you did not ask for this, you can ignore it.\n\nLoadline` }]);
      after(async () => void (await deliver(db)));
    }
  }
  return { done: "If this address has an owner account, a link is on its way. It works for one hour." };
}

/** Makes a new owner, or gives one a new password. */
export async function ownerStart(token: string, _: FormState, form: FormData): Promise<FormState> {
  const values = { name: get(form, "name"), email: get(form, "email").toLowerCase() }, word = String(form.get("password") ?? ""), link = await readLink(token);
  if (!link) return { error: "This link has expired or was already used. Make a new one." };
  const email = link.email || values.email;
  if (link.fresh && !values.name) return { error: "Fill in your name", values };
  if (!z.email().safeParse(email).success) return { error: "That email address does not look right", values };
  if (word.length < 12) return { error: "Use at least 12 characters for the password. This account reaches every company.", values };
  if (word.length > 200) return { error: "This password is too long", values };
  const db = await getDb(), passwordHash = await hashPassword(word);
  const out = await db.transaction(async (tx) => {
    // Marking the link used first means it can only ever work once.
    if (link.fresh && (await tx.owners.one({ email }))) return "taken" as const;
    const row = await tx.ownerLinks.take({ id: tokenId(token), usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date() });
    if (!row) return null;
    const old = row.ownerId === null ? null : await tx.owners.one({ id: row.ownerId });
    if (row.ownerId !== null && !old) return null;
    const o = old ?? (await tx.owners.add({ name: values.name.slice(0, 80), email, passwordHash, createdAt: now() }));
    if (old) { await tx.owners.set({ id: old.id }, { passwordHash }); await tx.ownerSessions.remove({ ownerId: old.id }); }
    await tx.signInAttempts.remove({ email: `owner:${o.email}` });
    await tx.ownerLog.add({ at: now(), ownerId: o.id, who: o.name, title: old ? "Chose a new password" : `${o.name} became an owner`, sub: "Owners" });
    await tellOwners(tx);
    return o.id;
  });
  if (out === "taken") return { error: "This address already has an owner account. Sign in instead.", values };
  if (!out) return { error: "This link has expired or was already used. Make a new one.", values };
  await startOwner(out, true);
  redirect("/owner");
}
