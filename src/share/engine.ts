import type { DB, Row } from "@/db";
import type { Side, StepKind } from "@/db/schema";
import { Refuse } from "@/actions/refuse";
import { touch } from "@/actions/touch";
import { APP_NAME } from "@/lib/app";
import { addDays, dMonthYear } from "@/lib/dates";
import { firstWord, money } from "@/lib/format";
import { hireCost, type Terms } from "@/lib/hire";
import { appUrl, type Mail } from "@/lib/mail";
import { newToken, tokenId } from "@/lib/passwords";
import { other } from "@/lib/sides";
import { applied, OPEN_END, STEP_NAMES, stepText } from "@/lib/steps";

/** Who is saying something about a shared hire: a person in one of the two companies, or someone who followed a link. */
export type Actor = { tx: DB; at: Date; on: string; side: Side; companyId: number | null; company: string; who: string; role: string; mail(m: Omit<Mail, "companyId">): void };
export type ShareRow = Row<"shares">;
export type StepRow = Row<"shareSteps">;
export type Say = { kind: StepKind; from: string; to?: string; dayRate?: number | null; standbyRate?: number | null; note?: string | null };

export const end = (sh: ShareRow, side: Side) => (side === "in" ? { id: sh.inId, name: sh.inName, rentalId: sh.inRentalId } : { id: sh.outId, name: sh.outName, rentalId: sh.outRentalId });
/** Which side of it a company is on. Null for any company that has nothing to do with it. */
export const sideIn = (sh: ShareRow, companyId: number): Side | null => (sh.inId === companyId ? "in" : sh.outId === companyId ? "out" : null);
export const termsOf = (sh: ShareRow) => ({ startOn: sh.startOn, endOn: sh.endOn, returnedOn: sh.offOn, dayRate: sh.dayRate, standbyRate: sh.standbyRate, rates: sh.rates, marks: sh.marks, countLast: sh.countLast, breakdownPct: sh.breakdownPct });

/** A shared hire, only for a company that is part of it. */
export async function myShare(tx: DB, id: number, companyId: number) {
  const sh = await tx.shares.one({ id }), side = sh && sideIn(sh, companyId);
  if (!sh || !side) throw new Refuse("This shared hire was not found", 404);
  return { sh, side };
}

/** Writes a line in one company's log and its hire's history, and tells its open pages. */
async function note(a: Actor, sh: ShareRow, side: Side, e: { title: string; text: string; before?: string | null; after?: string | null }) {
  const to = end(sh, side);
  if (!to.id) return;
  if (to.id !== a.companyId) await touch(a.tx, to.id, { by: null, who: a.company, entity: "share", entityId: sh.id });
  await a.tx.activity.add({ companyId: to.id, at: a.at, who: a.who, whoSub: to.id === a.companyId ? a.role : a.company, title: e.title, sub: `Shared hire, ${sh.item}`, short: e.text, before: e.before ?? null, after: e.after ?? null, kind: "changed", area: "Rentals", entity: to.rentalId ? "rental" : "share", entityId: to.rentalId ?? sh.id });
  if (to.rentalId) await a.tx.history.add({ companyId: to.id, entity: "rental", entityId: to.rentalId, at: a.at, who: a.who, text: e.text });
}
/** A link for someone without an account. It shows one hire and nothing else. */
export async function keyFor(tx: DB, sh: ShareRow, side: Side, email: string) {
  const token = newToken();
  await tx.shareKeys.add({ id: tokenId(token), shareId: sh.id, linkId: sh.linkId!, side, email, expiresAt: new Date(Date.now() + 14 * 86400000) });
  return `${appUrl()}/hire/${token}`;
}
/** Lets the other side know: in their own Rigvara when they have one, otherwise by email with a link. */
export async function tellOther(a: Actor, sh: ShareRow, e: { key: string; title: string; sub: string; tone?: "red" | "yellow" | "blue"; note?: string | null }) {
  const side = other(a.side), to = end(sh, side);
  if (to.id) {
    await a.tx.alerts.put({ companyId: to.id, key: `event:share:${e.key}` }, { kind: "shared", title: e.title, sub: e.sub, href: to.rentalId ? `/rentals?id=${to.rentalId}` : "/rentals", tone: e.tone ?? "blue", siteId: null, event: true, by: null, at: new Date() });
    return;
  }
  if (!sh.guest) return;
  const link = await keyFor(a.tx, sh, side, sh.guest.email);
  a.mail({ to: `${sh.guest.name || to.name} <${sh.guest.email}>`, subject: e.title, entity: "share", entityId: sh.id,
    body: `Hello ${sh.guest.name ? firstWord(sh.guest.name) : "there"},\n\n${e.note ? `${e.note}\n\n` : ""}${e.sub}\n\nLook at it and answer here. You do not need an account, and the link works for 14 days.\n${link}\n\n${a.who}\n${a.company}, through ${APP_NAME}` });
}

function check(sh: ShareRow, s: Required<Pick<Say, "kind" | "from">> & { to: string }, on: string) {
  const mark = s.kind === "standby" || s.kind === "breakdown" || s.kind === "working";
  if (s.to < s.from) throw new Refuse(s.kind === "start" ? "The off-hire date is before the start date" : "The last day is before the first");
  if (s.kind !== "start" && !sh.agreed) throw new Refuse(`The start of this hire is not agreed yet`);
  if (s.kind !== "start" && s.from < sh.startOn) throw new Refuse(`The hire only started on ${dMonthYear(sh.startOn)}`);
  if (sh.offOn && s.kind !== "start" && (s.kind === "extend" || (mark && s.from > sh.offOn))) throw new Refuse(`Both sides agreed that this hire ended on ${dMonthYear(sh.offOn)}`);
  if (mark && s.to !== OPEN_END && s.to > on) throw new Refuse("These days are still to come. Say from which day on instead.");
  if (s.kind === "offhire" && s.from > addDays(on, 120)) throw new Refuse("That is too far ahead. Change the planned off-hire instead.");
}
const same = (x: StepRow, s: { from: string; to: string; dayRate: number | null; standbyRate: number | null }) => x.from === s.from && x.to === s.to && x.dayRate === s.dayRate && x.standbyRate === s.standbyRate;

/** One side says something. It only counts once the other side agrees. */
export async function propose(a: Actor, sh: ShareRow, say: Say, quiet?: true): Promise<{ step: StepRow; agreed: boolean }> {
  const s = { kind: say.kind, from: say.from, to: say.to ?? say.from, dayRate: say.dayRate ?? null, standbyRate: say.standbyRate ?? null, note: say.note?.trim() || null };
  if (sh.status === "stopped") throw new Refuse("This hire is not shared any more");
  check(sh, s, a.on);
  const open = await a.tx.shareSteps.find({ shareId: sh.id, kind: s.kind, status: "open" }, { sort: { id: 1 } });
  const theirs = open.find((x) => x.side !== a.side);
  // Both said the same thing, so there is nothing left to ask.
  if (theirs && same(theirs, s)) { await agree(a, sh, theirs); return { step: theirs, agreed: true }; }
  for (const x of open) await a.tx.shareSteps.set({ id: x.id }, x.side === a.side ? { status: "withdrawn", answeredAt: a.at } : { status: "answered", answerWho: a.who, answerCompany: a.company, answeredAt: a.at, reason: s.note });
  const step = await a.tx.shareSteps.add({ ...s, shareId: sh.id, side: a.side, company: a.company, who: a.who, at: a.at });
  const text = stepText(s, sh.currency);
  await note(a, sh, a.side, { title: `${STEP_NAMES[s.kind]} sent to ${end(sh, other(a.side)).name}`, text: `Asked ${end(sh, other(a.side)).name}: ${text}`, before: null, after: text });
  if (end(sh, other(a.side)).id) await note(a, sh, other(a.side), { title: `${a.company}: ${STEP_NAMES[s.kind].toLowerCase()}`, text: `${a.company} says: ${text}`, before: null, after: text });
  if (!quiet) await tellOther(a, sh, { key: `${step.id}:ask`, tone: "yellow", title: `${a.company}${theirs ? " named another date" : " asks you to confirm"}: ${sh.item}`, sub: `${text}${s.note && end(sh, other(a.side)).id ? `. ${s.note}` : ""}`, note: s.note });
  return { step, agreed: false };
}

/** Puts what was agreed into both companies' own records, in one go. */
async function settle(a: Actor, sh: ShareRow) {
  const t = termsOf(sh);
  for (const side of ["in", "out"] as const) { const e = end(sh, side); if (e.id && e.rentalId) await a.tx.rentals.set({ id: e.rentalId, companyId: e.id }, t); }
}
export async function agree(a: Actor, sh: ShareRow, step: StepRow, more: { collectOn?: string | null; collectNote?: string | null } = {}) {
  if (sh.status === "stopped") throw new Refuse("This hire is not shared any more");
  if (step.status !== "open") throw new Refuse("This was already answered");
  if (step.side === a.side) throw new Refuse(`${end(sh, other(a.side)).name} has to answer this`);
  const was = termsOf(sh), { returnedOn, ...to } = { returnedOn: was.returnedOn, ...applied(was, step) };
  const now: ShareRow = { ...sh, ...to, offOn: returnedOn, agreed: true, ...(step.kind === "offhire" ? { collectOn: more.collectOn ?? null, collectNote: more.collectNote ?? null } : {}) };
  // Taking the step first means two answers at the same moment cannot both count.
  if (!(await a.tx.shareSteps.take({ id: step.id, status: "open" }, { status: "agreed", answerWho: a.who, answerCompany: a.company, answeredAt: a.at, reason: more.collectNote ?? null }))) throw new Refuse("This was already answered");
  const { id: _, ...set } = now;
  await a.tx.shares.set({ id: sh.id }, set);
  await settle(a, now);
  const text = stepText(step, sh.currency), title = `Agreed: ${STEP_NAMES[step.kind].toLowerCase()}`;
  await note(a, now, a.side, { title, text: `Agreed with ${step.company}: ${text}`, before: step.kind === "offhire" ? "On hire" : null, after: text });
  await note(a, now, step.side, { title, text: `${a.company} agreed: ${text}`, before: step.kind === "offhire" ? "On hire" : null, after: text });
  if (step.kind === "offhire") await saved(a, sh, now);
  await tellOther(a, now, { key: `${step.id}:yes`, title: `${a.company} agreed: ${sh.item}`, sub: `${text}${more.collectOn ? `. Collection is planned for ${dMonthYear(more.collectOn)}` : ""}${more.collectNote ? `. ${more.collectNote}` : ""}` });
  return now;
}
/** What the operator does not pay now that an earlier last day was agreed. Written down because it happened, not because it was hoped for. */
async function saved(a: Actor, was: ShareRow, now: ShareRow) {
  if (!now.inId || !now.offOn || now.offOn >= a.on) return;
  const running: Terms = { ...termsOf(was), returnedOn: null }, amount = hireCost(running, a.on).cost - hireCost(termsOf(now), a.on).cost;
  if (amount > 0) await a.tx.results.add({ companyId: now.inId, side: "in", kind: "late", title: `${was.item}: both sides agreed it stopped on ${dMonthYear(now.offOn)}`, amount, currency: was.currency, on: a.on, who: a.who, rentalId: now.inRentalId });
}
export async function disagree(a: Actor, sh: ShareRow, step: StepRow, reason: string) {
  if (step.side === a.side) throw new Refuse(`${end(sh, other(a.side)).name} has to answer this`);
  if (!(await a.tx.shareSteps.take({ id: step.id, status: "open" }, { status: "disagreed", answerWho: a.who, answerCompany: a.company, answeredAt: a.at, reason }))) throw new Refuse("This was already answered");
  const text = stepText(step, sh.currency);
  await note(a, sh, a.side, { title: `Disagreed: ${STEP_NAMES[step.kind].toLowerCase()}`, text: `Disagreed with ${step.company}: ${text}. ${reason}`, before: text, after: "Not agreed" });
  await note(a, sh, step.side, { title: `${a.company} disagrees: ${STEP_NAMES[step.kind].toLowerCase()}`, text: `${a.company} disagrees: ${text}. ${reason}`, before: text, after: "Not agreed" });
  await tellOther(a, sh, { key: `${step.id}:no`, tone: "red", title: `${a.company} disagrees: ${sh.item}`, sub: `You said: ${text}. They say: ${reason}`, note: null });
}
export const costOf = (sh: ShareRow, on: string) => { const c = hireCost(termsOf(sh), on); return { ...c, text: money(c.cost, sh.currency) }; };
