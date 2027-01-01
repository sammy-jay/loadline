import { getDb, type DB } from "@/db";
import { Refuse } from "@/actions/refuse";
import { touch } from "@/actions/touch";
import { now } from "@/lib/clock";
import { local } from "@/lib/dates";
import { allow } from "@/lib/limits";
import { deliver, post, type Mail } from "@/lib/mail";
import { tokenId } from "@/lib/passwords";
import { other } from "@/lib/sides";
import { agree, disagree, end, propose, type Actor } from "./engine";
import { readKey } from "./company";

/* What someone can do who followed a link and has no account. Each link reaches one hire or one quote. */
const named = (s: string) => { const n = s.trim().slice(0, 80); if (n.length < 2) throw new Refuse("Fill in your name"); return n; };

export async function answerAsGuest(token: string, i: { stepId: number; agree: boolean; name: string; reason?: string; from?: string | null }) {
  const db = await getDb(), who = named(i.name);
  await allow(db, `guest:${tokenId(token)}`, 30, 60);
  const mails: Mail[] = [];
  await db.transaction(async (tx) => {
    mails.length = 0;
    const found = await readKey(tx, token), sh = found?.share;
    if (!found || !sh || sh.status !== "open") throw new Refuse("This link no longer works. Ask for a new one.");
    const { key, link } = found, step = await tx.shareSteps.one({ id: i.stepId, shareId: sh.id });
    if (end(sh, key.side).id) throw new Refuse("This hire is now in your company's own account. Sign in to answer.");
    if (!step) throw new Refuse("This was not found", 404);
    const at = now(), owner = end(sh, other(key.side)).id!;
    const a: Actor = { tx, at, on: local(at).date, side: key.side, companyId: null, company: link.toName, who, role: "", mail: (m) => void mails.push({ companyId: owner, ...m }) };
    if (i.agree) await agree(a, sh, step);
    else if (i.from && i.from !== step.from) await propose(a, sh, { kind: step.kind, from: i.from, to: step.kind === "start" ? step.to : step.from === step.to ? i.from : step.to, dayRate: step.dayRate, standbyRate: step.standbyRate, note: i.reason?.trim().slice(0, 1000) });
    else { const why = i.reason?.trim().slice(0, 1000); if (!why) throw new Refuse("Say why you do not agree"); await disagree(a, sh, step, why); }
    if (mails.length) await post(tx, mails);
  });
  if (mails.length) void deliver(db);
}
/** "No thanks" to being connected. */
export async function declineLink(token: string) {
  const db = await getDb();
  await allow(db, `guest:${tokenId(token)}`, 30, 60);
  await db.transaction(async (tx) => {
    const found = await readKey(tx, token);
    if (!found || found.link.status !== "invited") throw new Refuse("This invitation is not open any more");
    const { link } = found;
    await tx.links.set({ id: link.id }, { status: "declined", stoppedAt: now(), stoppedBy: link.toName });
    await tx.shareKeys.remove({ linkId: link.id });
    for (const sh of await tx.shares.find({ linkId: link.id, status: "open" })) await tx.shares.set({ id: sh.id }, { status: "stopped", stoppedAt: now(), stoppedBy: link.toName });
    await tx.contractors.set({ id: link.fromPartyId, companyId: link.fromId }, { linkId: null });
    await touch(tx, link.fromId, { by: null, who: link.toName, entity: "contractor", entityId: link.fromPartyId });
    await tx.activity.add({ companyId: link.fromId, at: now(), who: link.who || link.toName, whoSub: link.toName, title: `${link.toName} does not want to share hires`, sub: "Shared hires", before: "Invited", after: "Said no", kind: "changed", area: "Contractors", entity: "contractor", entityId: link.fromPartyId });
  });
}

export async function readQuote(db: DB, token: string) {
  const q = /^[\w-]{20,100}$/.test(token) ? await db.quotes.one({ key: tokenId(token) }) : null;
  if (!q || q.status === "draft") return null;
  const [co, con] = await Promise.all([db.companies.one({ id: q.companyId }), db.contractors.one({ id: q.contractorId, companyId: q.companyId })]);
  return co && con && !co.pausedAt ? { q, from: co.name, to: con.name, late: q.status === "sent" && q.validUntil < local(now()).date } : null;
}
export async function answerQuote(token: string, i: { accept: boolean; name: string; reason?: string }) {
  const db = await getDb(), who = named(i.name);
  await allow(db, `guest:${tokenId(token)}`, 30, 60);
  await db.transaction(async (tx) => {
    const found = await readQuote(tx, token);
    if (!found) throw new Refuse("This link no longer works. Ask for a new one.");
    const { q, to } = found, at = now();
    if (found.late) throw new Refuse("This quote has run out. Ask for a new one.");
    if (!(await tx.quotes.take({ id: q.id, status: "sent" }, { status: i.accept ? "accepted" : "declined", decidedAt: at, decidedBy: who }))) throw new Refuse("This quote was already answered");
    const rev = await touch(tx, q.companyId, { by: null, who: to, entity: "quote", entityId: q.id }), said = i.accept ? "accepted" : "declined", why = i.reason?.trim().slice(0, 500);
    await tx.activity.add({ companyId: q.companyId, at, who, whoSub: to, title: `Quote ${q.number} ${said}`, sub: why || to, short: `${q.number} ${said}`, before: "Sent", after: i.accept ? "Accepted" : "Declined", kind: "changed", area: "Quotes", entity: "quote", entityId: q.id });
    await tx.alerts.add({ companyId: q.companyId, key: `event:${rev}:quote`, kind: "money", title: `${to} ${said} quote ${q.number}`, sub: `${who}${why ? `: ${why}` : ""}`, href: `/quotes?id=${q.id}`, tone: i.accept ? "blue" : "red", siteId: null, event: true, by: null, at: new Date() });
  });
}
