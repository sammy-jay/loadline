import { action, day, email, find, id, maybe, Refuse, text, z, type Ctx, type Row } from "./engine";
import { confirmed } from "./company";
import { stopShare } from "./rentals";
import { allow } from "@/lib/limits";
import { APP_NAME } from "@/lib/app";
import { appUrl } from "@/lib/mail";
import { firstWord } from "@/lib/format";
import { newToken, tokenId } from "@/lib/passwords";
import { other } from "@/lib/sides";
import { stepText } from "@/lib/steps";
import { agree, disagree, end, myShare, propose, tellOther, type ShareRow } from "@/share/engine";
import { acceptLink, actorOf, bookIn, match, shareOf } from "@/share/company";

const inDays = (n: number) => new Date(Date.now() + n * 86400000);
/** The connection to the company behind a contractor or client. Made when there is none yet, and only open once they say yes. */
async function linkFor(c: Ctx, con: Row<"contractors">, to?: { email: string; who: string }) {
  const had = con.linkId ? await c.tx.links.one({ id: con.linkId }) : null;
  if (had && (had.status === "open" || had.status === "invited")) {
    if (had.status === "invited" && to && to.email !== had.email) { await c.tx.links.set({ id: had.id }, to); return { ...had, ...to }; }
    return had;
  }
  if (!to) throw new Refuse(`Fill in who at ${con.name} should look at it`);
  if ((await c.tx.users.find({ companyId: c.companyId, email: to.email })).length) throw new Refuse("This is an address in your own company. Use one of the other company.");
  const link = await c.tx.links.add({ fromId: c.companyId, fromName: c.s.company.name, fromPartyId: con.id, fromSide: con.side, toName: con.name, email: to.email, who: to.who, at: c.at });
  await c.tx.contractors.set({ id: con.id }, { linkId: link.id, ...(con.contactEmail ? {} : { contactEmail: to.email, contactName: to.who || null, contactRole: "Contact" }) });
  return link;
}
const person = { email: z.union([z.literal(""), email]).optional(), who: z.string().trim().max(80).default("") };
const who = (i: { email?: string; who: string }) => (i.email ? { email: i.email, who: i.who } : undefined);

export const shareActions = {
  /** Shares one hire with the company on the other side of it. */
  "share.start": action({
    need: ["Rentals", "Edit"], input: z.object({ rentalId: id, ...person, message: maybe(1000) }),
    async run(c, i) {
      await allow(c.tx, `share:${c.companyId}`, 60, 60);
      await confirmed(c);
      const r = await find(c, "rentals", i.rentalId, "The hire"), con = await find(c, "contractors", r.contractorId, "The other company");
      if (r.cancelledAt) throw new Refuse("This hire was cancelled");
      if (r.shareId && (await shareOf(c, r))) throw new Refuse("This hire is shared already");
      const link = await linkFor(c, con, who(i)), open = link.status === "open", far = open ? (link.fromId === c.companyId ? { id: link.toId, name: link.toName } : { id: link.fromId, name: link.fromName }) : { id: null, name: con.name };
      const mine = { id: c.companyId, name: c.s.company.name, rentalId: r.id }, inn = r.side === "in" ? mine : { ...far, rentalId: null }, out = r.side === "out" ? mine : { ...far, rentalId: null };
      const sh: ShareRow = await c.tx.shares.add({
        linkId: link.id, inId: inn.id, inName: inn.name, inRentalId: inn.rentalId, outId: out.id, outName: out.name, outRentalId: out.rentalId, startedBy: r.side, guest: open ? null : { name: link.who, email: link.email },
        item: r.name, serial: r.serial, waybill: r.waybill, site: c.s.sites.find((x) => x.id === r.siteId)?.name ?? "", currency: r.currency, startOn: r.startOn, endOn: r.endOn, offOn: r.returnedOn, dayRate: r.dayRate, standbyRate: r.standbyRate, rates: r.rates, marks: r.marks,
        countLast: r.countLast ?? con.countLast ?? c.s.company.countLast, breakdownPct: r.breakdownPct ?? con.breakdownPct ?? 0, at: c.at,
      });
      await c.tx.rentals.set({ id: r.id }, { shareId: sh.id });
      await propose(actorOf(c, r.side), sh, { kind: "start", from: r.startOn, to: r.endOn, dayRate: r.dayRate, standbyRate: r.standbyRate, note: i.message });
      return { id: sh.id, connected: open };
    },
  }),
  "share.answer": action({
    need: ["Rentals", "Edit"],
    input: z.object({ stepId: id, agree: z.boolean(), reason: maybe(1000), /** Another date, when they do not agree. */ from: day("the date").nullish(), to: day("the last day").nullish(), dayRate: z.number().int().positive().nullish(), /** Our own hire this belongs to. Empty: a new one. */ rentalId: id.nullish(), siteId: id.nullish(), collectOn: day("the collection date").nullish(), collectNote: maybe(500) }),
    async run(c, i) {
      const step = await c.tx.shareSteps.one({ id: i.stepId });
      if (!step) throw new Refuse("This was not found", 404);
      let { sh, side } = await myShare(c.tx, step.shareId, c.companyId);
      const a = actorOf(c, side);
      if (!i.agree) {
        if (i.from && (i.from !== step.from || (i.to ?? step.to) !== step.to || (i.dayRate ?? step.dayRate) !== step.dayRate)) {
          await propose(a, sh, { kind: step.kind, from: i.from, to: i.to ?? (step.kind === "offhire" || step.kind === "extend" || step.kind === "rate" ? i.from : step.to), dayRate: i.dayRate ?? step.dayRate, standbyRate: step.standbyRate, note: i.reason });
          return { asked: true };
        }
        if (!i.reason) throw new Refuse("Say why you do not agree");
        await disagree(a, sh, step, i.reason);
        return { asked: false };
      }
      // The first time we say yes, the hire goes into our own books.
      if (!end(sh, side).rentalId) {
        const link = sh.linkId ? await c.tx.links.one({ id: sh.linkId }) : null, partyId = link && (link.fromId === c.companyId ? link.fromPartyId : link.toPartyId);
        if (!partyId) throw new Refuse("Connect to this company first");
        if (i.siteId && !c.s.sites.some((x) => x.id === i.siteId)) throw new Refuse("This site does not exist");
        if (i.rentalId) await match(c.tx, sh, side, c.companyId, i.rentalId, partyId);
        else await bookIn(c.tx, sh, side, c.companyId, partyId, side === "in" ? i.siteId ?? c.s.sites.find((x) => x.name === sh.site)?.id ?? c.s.sites.find((x) => x.kind === "field")?.id ?? null : null);
        sh = (await c.tx.shares.one({ id: sh.id }))!;
      }
      await agree(a, sh, step, { collectOn: i.collectOn, collectNote: i.collectNote });
      return { asked: false, rentalId: end(sh, side).rentalId };
    },
  }),
  "share.withdraw": action({
    need: ["Rentals", "Edit"], input: z.object({ stepId: id }),
    async run(c, i) {
      const step = await c.tx.shareSteps.one({ id: i.stepId });
      if (!step) throw new Refuse("This was not found", 404);
      const { sh, side } = await myShare(c.tx, step.shareId, c.companyId);
      if (step.side !== side) throw new Refuse("Only the side that asked can take it back");
      if (step.kind === "start" && !sh.agreed) throw new Refuse("Stop sharing the hire instead");
      if (!(await c.tx.shareSteps.take({ id: step.id, status: "open" }, { status: "withdrawn", answeredAt: c.at }))) throw new Refuse("This was already answered");
      await c.log({ title: "Question taken back", sub: `Shared hire, ${sh.item}`, before: "Waiting for an answer", after: "Taken back", kind: "changed", area: "Rentals", entity: "rental", entityId: end(sh, side).rentalId ?? undefined });
    },
  }),
  /** Sends the question again, for instance when the link got lost. */
  "share.remind": action({
    need: ["Rentals", "Edit"], input: z.object({ stepId: id }),
    async run(c, i) {
      await allow(c.tx, `remind:${c.companyId}:${i.stepId}`, 3, 24 * 60);
      const step = await c.tx.shareSteps.one({ id: i.stepId });
      if (!step) throw new Refuse("This was not found", 404);
      const { sh, side } = await myShare(c.tx, step.shareId, c.companyId);
      if (step.side !== side || step.status !== "open") throw new Refuse("There is nothing to remind them of");
      await tellOther(actorOf(c, side), sh, { key: `${step.id}:again:${c.on}`, tone: "yellow", title: `Waiting for your answer: ${sh.item}`, sub: stepText(step, sh.currency), note: step.note });
      await c.tx.shareSteps.set({ id: step.id }, { remindedAt: c.at });
    },
  }),
  "share.stop": action({
    need: ["Rentals", "Edit"], input: z.object({ id, reason: maybe(500) }),
    async run(c, i) {
      const { sh, side } = await myShare(c.tx, i.id, c.companyId);
      if (sh.status === "stopped") throw new Refuse("This hire is not shared any more");
      await stopShare(c, sh, i.reason ?? "");
      const r = end(sh, side).rentalId;
      if (r) await c.hist("rental", r, `Stopped sharing with ${end(sh, other(side)).name}`);
      await c.log({ title: `${sh.item.split(",")[0]} is not shared any more`, sub: `With ${end(sh, other(side)).name}`, before: "Shared", after: "Not shared", kind: "removed", area: "Rentals", entity: "rental", entityId: r ?? undefined, detail: { reason: i.reason ?? undefined } });
    },
  }),
  /** Asks a contractor or client to use Rigvara too, without sharing a hire yet. */
  "link.invite": action({
    need: ["Rentals", "Edit"], input: z.object({ id, ...person, message: maybe(1000) }),
    async run(c, i) {
      await allow(c.tx, `invite:${c.companyId}`, 30, 60);
      await confirmed(c);
      const con = await find(c, "contractors", i.id, "This company"), link = await linkFor(c, con, who(i) ?? (con.contactEmail ? { email: con.contactEmail, who: con.contactName ?? "" } : undefined));
      if (link.status === "open") throw new Refuse(`You are already connected to ${con.name}`);
      const token = newToken();
      await c.tx.shareKeys.add({ id: tokenId(token), shareId: null, linkId: link.id, side: other(link.fromSide), email: link.email, expiresAt: inDays(14) });
      c.mail({ to: `${link.who || con.name} <${link.email}>`, subject: `${c.s.company.name} wants to share hire records with you`, entity: "contractor", entityId: con.id, body: `Hello ${link.who ? firstWord(link.who) : "there"},\n\n${i.message ? `${i.message}\n\n` : ""}${c.s.company.name} keeps its hires in ${APP_NAME}, and would like both of you to work from the same dates and day rates. You only see what you both share.\n\nSee what it is, and accept or say no:\n${appUrl()}/hire/${token}\n\nThe link works for 14 days.\n\n${c.s.user.name}\n${c.s.company.name}` });
      await c.hist("contractor", con.id, `Invited to ${APP_NAME}`);
      await c.log({ title: `${con.name} invited to ${APP_NAME}`, sub: link.email, short: `${con.shortName} invited`, before: null, after: "Waiting for them", kind: "added", area: "Contractors", entity: "contractor", entityId: con.id });
    },
  }),
  "link.accept": action({
    need: ["People and roles", "Full"], input: z.object({ token: z.string().max(200), partyId: id.nullish() }),
    run: (c, i) => acceptLink(c.tx, i.token, { companyId: c.companyId, name: c.s.company.name, kind: c.s.company.kind, userId: c.s.user.id, who: c.s.user.name, role: c.s.user.role, at: c.at }, i.partyId ?? null),
  }),
  "link.stop": action({
    need: ["People and roles", "Full"], input: z.object({ id }),
    async run(c, i) {
      const con = await find(c, "contractors", i.id, "This company"), link = con.linkId ? await c.tx.links.one({ id: con.linkId }) : null;
      if (!link || (link.fromId !== c.companyId && link.toId !== c.companyId) || link.status === "stopped") throw new Refuse("You are not connected to this company");
      for (const sh of await c.tx.shares.find({ linkId: link.id, status: "open" })) await stopShare(c, sh, "");
      await c.tx.links.set({ id: link.id }, { status: "stopped", stoppedAt: c.at, stoppedBy: c.s.company.name });
      await c.tx.shareKeys.remove({ linkId: link.id });
      for (const x of await c.tx.contractors.find({ linkId: link.id })) await c.tx.contractors.set({ id: x.id }, { linkId: null });
      await c.log({ title: `Not connected to ${con.name} any more`, sub: "Shared hires", before: "Connected", after: "Stopped", kind: "removed", area: "Contractors", entity: "contractor", entityId: con.id });
    },
  }),
};
