import { email, id, maybe, Refuse, text, touch, z } from "@/actions/engine";
import { newCompany } from "@/actions/new-company";
import { getDb, type DB, type Row } from "@/db";
import { tables, type TableName } from "@/db/schema";
import { now } from "@/lib/clock";
import { moment } from "@/lib/dates";
import { firstWord } from "@/lib/format";
import { appUrl, mailbox, post, sendNow, why, type Mail } from "@/lib/mail";
import { tellOwners } from "@/lib/owner-room";
import { checkPassword, hashPassword, newToken, tokenId } from "@/lib/passwords";
import { dropCompanyFiles } from "@/lib/storage";
import type { Owner } from "./auth";

type Ctx = {
  tx: DB; o: Owner; at: Date;
  /** The owner's own log. */
  log(title: string, sub?: string, companyId?: number | null): Promise<unknown>;
  /** The same act in the company's activity log, so its people can always see what was done to them. */
  inCompany(companyId: number, e: { title: string; before: string | null; after: string; kind: "added" | "changed" | "removed"; userId?: number }): Promise<void>;
  mail(m: Mail): void;
};
type Def<S extends z.ZodType> = { input: S; run(c: Ctx, i: z.output<S>): Promise<unknown> };
const act = <S extends z.ZodType>(d: Def<S>) => d as unknown as Def<z.ZodType>;
const HOUR = 3600000;

const company = async (tx: DB, id: number) => { const c = await tx.companies.one({ id }); if (!c) throw new Refuse("This company is not here any more", 404); return c; };
async function person(tx: DB, id: number) {
  const u = await tx.users.one({ id });
  if (!u) throw new Refuse("This person is not here any more", 404);
  return { u, co: await company(tx, u.companyId) };
}
/** A link to join, or to choose a new password. An older one stops working. */
async function link(c: Ctx, u: Row<"users">, co: Row<"companies">) {
  const token = newToken(), kind = u.passwordHash ? "reset" : "invite";
  await c.tx.tokens.remove({ userId: u.id, kind });
  await c.tx.tokens.add({ id: tokenId(token), kind, userId: u.id, expiresAt: new Date(Date.now() + (kind === "reset" ? HOUR : 7 * 24 * HOUR)) });
  const url = `${appUrl()}/${kind === "reset" ? "reset" : "join"}/${token}`, hello = `Hello ${firstWord(u.name)},\n\n`;
  c.mail({ companyId: co.id, to: `${u.name} <${u.email}>`, entity: "user", entityId: u.id, ...(kind === "reset"
    ? { subject: "Choose a new Loadline password", body: `${hello}Choose a new password here. The link works for one hour.\n${url}\n\nIf you did not ask for this, you can ignore it.\n\nLoadline` }
    : { subject: `Your Loadline account for ${co.name}`, body: `${hello}${co.name} is ready on Loadline, and you are its ${u.role.toLowerCase()}.\n\nChoose a password here. The link works for seven days.\n${url}\n\nLoadline` }) });
  // With a mailbox it goes straight to them, and nobody else needs to hold it.
  return { name: u.name, email: u.email, kind, link: mailbox() ? null : url };
}
const lastAdmin = async (tx: DB, u: Row<"users">) => u.role === "Super admin" && u.status === "active" && (await tx.users.count({ companyId: u.companyId, role: "Super admin", status: "active" })) === 1;

const all: Record<string, Def<z.ZodType>> = {
  "company.add": act({
    input: z.object({ name: text("the company name", 80), field: text("the field or asset", 80), site: text("the first site", 60), currencies: z.array(z.enum(["USD", "NGN"])).min(1, "Pick at least one currency"), person: text("the name of their super admin", 80), email }),
    async run(c, i) {
      if (await c.tx.users.one({ email: i.email })) throw new Refuse("This email already has an account");
      const { co, user } = await newCompany(c.tx, i, { name: i.person, email: i.email, invited: true });
      await c.log(`${co.name} added`, `${user.name} is its super admin`, co.id);
      return { id: co.id, ...(await link(c, user, co)) };
    },
  }),
  "company.pause": act({
    input: z.object({ id, why: maybe(200) }),
    async run(c, i) {
      const co = await company(c.tx, i.id);
      if (co.pausedAt) throw new Refuse(`${co.name} is already paused`);
      await c.tx.companies.set({ id: co.id }, { pausedAt: c.at, pausedWhy: i.why });
      await c.inCompany(co.id, { title: "Access was paused", before: "Active", after: "Paused", kind: "changed" });
      await c.log(`${co.name} paused`, i.why ?? "No reason given", co.id);
    },
  }),
  "company.resume": act({
    input: z.object({ id }),
    async run(c, i) {
      const co = await company(c.tx, i.id);
      if (!co.pausedAt) throw new Refuse(`${co.name} is not paused`);
      await c.tx.companies.set({ id: co.id }, { pausedAt: null, pausedWhy: null });
      await c.inCompany(co.id, { title: "Access was opened again", before: "Paused", after: "Active", kind: "changed" });
      await c.log(`${co.name} opened again`, "", co.id);
    },
  }),
  "company.note": act({
    input: z.object({ id, note: z.string().trim().max(4000, "Keep the note under 4,000 characters"), was: z.string() }),
    async run(c, i) {
      const co = await company(c.tx, i.id), had = await c.tx.clientNotes.one({ id: co.id });
      if ((had?.note ?? "") !== i.was && had?.note !== i.note) throw new Refuse(`${had?.by ?? "Another owner"} changed this note while you were typing. Copy your text, then open the page again.`, 409);
      await c.tx.clientNotes.put({ id: co.id }, { note: i.note, by: c.o.name, at: c.at });
    },
  }),
  "person.link": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.status === "removed") throw new Refuse(`${u.name} has no access. Restore it first.`);
      const out = await link(c, u, co);
      await c.tx.signInAttempts.remove({ email: u.email });
      await c.inCompany(co.id, { title: out.kind === "reset" ? `A new password link was made for ${u.name}` : `${u.name} was invited again`, before: null, after: "Link made", kind: "changed", userId: u.id });
      await c.log(out.kind === "reset" ? `Password link for ${u.name}` : `Invite for ${u.name}`, co.name, co.id);
      return out;
    },
  }),
  "person.admin": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.role === "Super admin") throw new Refuse(`${u.name} is already a super admin`);
      if (u.status !== "active") throw new Refuse(`${u.name} cannot sign in yet`);
      await c.tx.users.set({ id: u.id }, { role: "Super admin", siteId: null });
      await c.inCompany(co.id, { title: `${u.name}'s role changed`, before: u.role, after: "Super admin", kind: "changed", userId: u.id });
      await c.log(`${u.name} made super admin`, co.name, co.id);
    },
  }),
  "person.signOut": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      await c.tx.sessions.remove({ userId: u.id });
      await c.inCompany(co.id, { title: `${u.name} was signed out everywhere`, before: null, after: "Signed out", kind: "changed", userId: u.id });
      await c.log(`${u.name} signed out everywhere`, co.name, co.id);
    },
  }),
  "person.remove": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.status === "removed") throw new Refuse(`${u.name} already has no access`);
      if (await lastAdmin(c.tx, u)) throw new Refuse(`${u.name} is the only super admin of ${co.name}. Make someone else super admin first, or pause the company.`);
      await c.tx.sessions.remove({ userId: u.id });
      await c.tx.tokens.remove({ userId: u.id });
      await c.tx.users.set({ id: u.id }, { status: "removed", removedAt: c.at });
      await c.inCompany(co.id, { title: `${u.name} lost access`, before: u.status === "invited" ? "Invited" : "Active", after: "Access removed", kind: "removed", userId: u.id });
      await c.log(`${u.name} lost access`, co.name, co.id);
    },
  }),
  "person.restore": act({
    input: z.object({ id }),
    async run(c, i) {
      const { u, co } = await person(c.tx, i.id);
      if (u.status !== "removed") throw new Refuse(`${u.name} already has access`);
      await c.tx.users.set({ id: u.id }, { status: u.passwordHash ? "active" : "invited", removedAt: null });
      await c.inCompany(co.id, { title: `${u.name} has access again`, before: "Access removed", after: u.passwordHash ? "Active" : "Invited", kind: "added", userId: u.id });
      await c.log(`${u.name} has access again`, co.name, co.id);
    },
  }),
  "letter.done": act({
    input: z.object({ id, done: z.boolean() }),
    async run(c, i) { if (!(await c.tx.messages.set({ id: i.id, companyId: null }, { doneAt: i.done ? c.at : null }))) throw new Refuse("This message is not here any more", 404); },
  }),
  "mail.again": act({
    input: z.object({ id }),
    async run(c, i) {
      const m = await c.tx.messages.one({ id: i.id });
      if (!m) throw new Refuse("This email is not here any more", 404);
      if (!mailbox()) throw new Refuse("No mailbox is connected yet, so nothing can go out");
      if (m.status !== "failed" || m.lostFiles) throw new Refuse("This email cannot be sent again");
      await c.tx.messages.set({ id: m.id }, { status: "waiting", tries: 0, error: null, nextAt: new Date() });
      await c.log("Email sent again", `To ${m.to}`, m.companyId);
      return { go: true };
    },
  }),
  "notice.add": act({
    input: z.object({ text: text("what it should say", 240), tone: z.enum(["blue", "yellow", "red"]), companyId: id.nullable(), until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "The last day is not a real date").nullable(), email: z.boolean() }),
    async run(c, i) {
      const co = i.companyId ? await company(c.tx, i.companyId) : null, until = i.until ? new Date(+moment(i.until) + 24 * HOUR) : null;
      if (until && until <= c.at) throw new Refuse("The last day has already passed");
      const n = await c.tx.notices.add({ text: i.text, tone: i.tone, companyId: i.companyId, at: c.at, by: c.o.name, until });
      const to = co ? [co] : await c.tx.companies.find({ pausedAt: null });
      if (i.email) for (const u of await c.tx.users.find({ companyId: { $in: to.map((x) => x.id) }, role: "Super admin", status: "active" })) c.mail({ companyId: u.companyId, to: `${u.name} <${u.email}>`, subject: "A notice about Loadline", body: `Hello ${firstWord(u.name)},\n\n${i.text}\n\nLoadline` });
      await stirAll(c.tx, to.map((x) => x.id));
      await c.log(`Notice for ${co?.name ?? "every company"}`, i.text, i.companyId);
      return { id: n.id };
    },
  }),
  "notice.end": act({
    input: z.object({ id }),
    async run(c, i) {
      const n = await c.tx.notices.take({ id: i.id, endedAt: null }, { endedAt: c.at });
      if (!n) throw new Refuse("This notice has already ended");
      await stirAll(c.tx, n.companyId ? [n.companyId] : (await c.tx.companies.find({})).map((x) => x.id));
      await c.log("Notice ended", n.text, n.companyId);
    },
  }),
  "me.name": act({ input: z.object({ name: text("your name", 80) }), async run(c, i) { await c.tx.owners.set({ id: c.o.id }, { name: i.name }); } }),
  "me.password": act({
    input: z.object({ old: z.string().max(200), word: z.string().min(12, "Use at least 12 characters for the new password").max(200, "This password is too long") }),
    async run(c, i) {
      const me = await c.tx.owners.one({ id: c.o.id }), key = `owner:${c.o.email}`;
      if (!me || !(await checkPassword(i.old, me.passwordHash))) throw new Refuse("Your current password is not right");
      await c.tx.owners.set({ id: me.id }, { passwordHash: await hashPassword(i.word) });
      // Every other device has to sign in with the new one.
      for (const s of await c.tx.ownerSessions.find({ ownerId: me.id })) if (s.id !== c.o.session) await c.tx.ownerSessions.remove({ id: s.id });
      await c.tx.signInAttempts.remove({ email: key });
      await c.log("Chose a new password", "Owners");
    },
  }),
  "owner.add": act({
    input: z.object({ name: text("their name", 80), email }),
    async run(c, i) {
      if (await c.tx.owners.one({ email: i.email })) throw new Refuse("This address already has an owner account");
      const token = newToken(), url = `${appUrl()}/owner/start/${token}`;
      await c.tx.ownerLinks.remove({ email: i.email, ownerId: null });
      await c.tx.ownerLinks.add({ id: tokenId(token), name: i.name, email: i.email, expiresAt: new Date(Date.now() + 48 * HOUR) });
      c.mail({ companyId: null, to: `${i.name} <${i.email}>`, subject: `${c.o.name} asked you to help run Loadline`, body: `Hello ${firstWord(i.name)},\n\nThis gives you an owner account, which reaches every company on Loadline. The link works for two days.\n${url}\n\nIf you did not expect this, ignore it.\n\nLoadline` });
      await c.log(`${i.name} invited as an owner`, i.email);
      return { name: i.name, email: i.email, kind: "owner", link: mailbox() ? null : url };
    },
  }),
  "owner.remove": act({
    input: z.object({ id }),
    async run(c, i) {
      if (i.id === c.o.id) throw new Refuse("You cannot remove yourself");
      const o = await c.tx.owners.one({ id: i.id });
      if (!o) throw new Refuse("This owner is not here any more", 404);
      await c.tx.owners.remove({ id: o.id });
      await c.tx.ownerSessions.remove({ ownerId: o.id });
      await c.tx.ownerLinks.remove({ ownerId: o.id });
      await c.log(`${o.name} is no longer an owner`, o.email);
    },
  }),
};
/** Open pages of these companies read their records again. */
async function stirAll(tx: DB, ids: number[]) { for (const id of ids) await touch(tx, id, { by: null, who: "Loadline" }); }

export async function runOwner(o: Owner, name: string, payload: unknown): Promise<{ result: unknown; mail?: "kept" | "waiting" }> {
  if (name === "company.delete") return { result: await deleteCompany(o, payload) };
  if (name === "mail.test") return { result: await testMail(o) };
  const def = Object.hasOwn(all, name) ? all[name] : undefined;
  if (!def) throw new Refuse("This action does not exist", 404);
  const read = def.input.safeParse(payload);
  if (!read.success) throw new Refuse(read.error.issues[0]?.message ?? "Check what you typed");
  const db = await getDb(), at = now();
  return db.transaction(async (tx) => {
    const mails: Mail[] = [];
    const c: Ctx = {
      tx, o, at, mail: (m) => void mails.push(m),
      log: (title, sub = "", companyId = null) => tx.ownerLog.add({ at, ownerId: o.id, who: o.name, title, sub, companyId }),
      async inCompany(companyId, { userId, ...e }) {
        // `user` makes open pages check whether they may stay open.
        await touch(tx, companyId, { by: null, who: "Loadline", entity: "user", entityId: userId ?? null });
        await tx.activity.add({ companyId, at, who: "Loadline", whoSub: "Support", sub: userId ? "Team" : "Settings", short: e.title, area: userId ? "Team" : "Settings", entity: userId ? "user" : "settings", entityId: userId ?? null, ...e });
      },
    };
    const result = (await def.run(c, read.data)) ?? null;
    await tellOwners(tx);
    const again = !!result && typeof result === "object" && "go" in result;
    return { result, mail: mails.length ? await post(tx, mails) : again ? ("waiting" as const) : undefined };
  });
}

/** Records about how Loadline is run. They stay when a company goes. */
const KEEP: TableName[] = ["companies", "ownerLog"];
/**
 * Removes a company and everything in it, for good. Only a paused company, so nobody is working in it, and only when its
 * name was typed. The company itself goes last: if this stops half way, it is still on the list and can be run again.
 */
async function deleteCompany(o: Owner, payload: unknown) {
  const read = z.object({ id, name: z.string() }).safeParse(payload), db = await getDb();
  if (!read.success) throw new Refuse("Check what you typed");
  const co = await company(db, read.data.id);
  if (!co.pausedAt) throw new Refuse(`Pause ${co.name} first. Then nobody is working in it while it is deleted.`);
  if (read.data.name.trim() !== co.name) throw new Refuse("The name does not match");
  const people = await db.users.find({ companyId: co.id }), ids = people.map((u) => u.id);
  await db.sessions.remove({ userId: { $in: ids } });
  await db.tokens.remove({ userId: { $in: ids } });
  await dropCompanyFiles(co.id);
  for (const t of Object.keys(tables) as TableName[]) if (!KEEP.includes(t)) await db.raw.collection(t).deleteMany({ companyId: co.id });
  await db.transaction(async (tx) => {
    await tx.pulse.remove({ id: co.id });
    await tx.clientNotes.remove({ id: co.id });
    await tx.companies.remove({ id: co.id });
    await tx.ownerLog.add({ at: now(), ownerId: o.id, who: o.name, title: `${co.name} deleted`, sub: `${people.length} ${people.length === 1 ? "person" : "people"}, and all records and files` });
    await tellOwners(tx);
  });
  return null;
}
async function testMail(o: Owner) {
  if (!mailbox()) throw new Refuse("No mailbox is connected yet");
  try { await sendNow({ companyId: null, to: o.email, subject: "Loadline can send email", body: "This is a test from your owner dashboard. The mailbox works.\n\nLoadline" }); } catch (e) { throw new Refuse(why(e)); }
  return { to: o.email };
}
