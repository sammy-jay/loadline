import { getDb, type Row } from "@/db";
import type { Side } from "@/db/schema";
import { reader } from "@/lib/once";
import { now, today } from "@/lib/clock";
import { stepText } from "@/lib/steps";
import { other, sidesOf } from "@/lib/sides";
import { post, type Mail } from "@/lib/mail";
import { end, sideIn, tellOther } from "@/share/engine";

type Step = Row<"shareSteps">;
export type StepView = { id: number; mine: boolean; kind: Step["kind"]; text: string; status: Step["status"]; who: string; company: string; at: string; note: string | null; answerWho: string | null; answerCompany: string | null; answeredAt: string | null; reason: string | null; from: string; to: string; dayRate: number | null; standbyRate: number | null };
export type ShareView = { id: number; agreed: boolean; stopped: string | null; with: string; connected: boolean; by: string | null; collectOn: string | null; collectNote: string | null; steps: StepView[] };
/** Something the other side said, that someone here has to answer. */
export type AskRow = { stepId: number; shareId: number; kind: Step["kind"]; text: string; from: string; to: string; dayRate: number | null; standbyRate: number | null; item: string; serial: string; site: string; company: string; who: string; at: string; note: string | null; currency: "USD" | "NGN"; side: Side; rentalId: number | null; /** Hires of our own this could be. */ matches: { id: number; label: string }[] };

const load = reader(async (companyId: number) => {
  const db = await getDb(), shares = [...(await db.shares.find({ inId: companyId })), ...(await db.shares.find({ outId: companyId }))];
  const steps = shares.length ? await db.shareSteps.find({ shareId: { $in: shares.map((s) => s.id) } }, { sort: { id: -1 } }) : [];
  return { shares, steps };
});
export const getShares = async (companyId: number): Promise<Map<number, ShareView>> => {
  const { shares, steps } = await load(companyId), out = new Map<number, ShareView>();
  for (const sh of [...shares].sort((a, b) => a.id - b.id)) {
    const side = sideIn(sh, companyId)!, mine = end(sh, side), far = end(sh, other(side));
    if (!mine.rentalId) continue;
    out.set(mine.rentalId, {
      id: sh.id, agreed: sh.agreed, stopped: sh.status === "stopped" ? sh.stoppedBy ?? "" : null, with: far.name, connected: !!far.id, by: sh.guest?.email ?? null, collectOn: sh.collectOn, collectNote: sh.collectNote,
      steps: steps.filter((x) => x.shareId === sh.id).map((x) => ({ id: x.id, mine: x.side === side, kind: x.kind, text: stepText(x, sh.currency), status: x.status, who: x.who, company: x.company, at: x.at.toISOString(), note: x.note, answerWho: x.answerWho, answerCompany: x.answerCompany, answeredAt: x.answeredAt?.toISOString() ?? null, reason: x.reason, from: x.from, to: x.to, dayRate: x.dayRate, standbyRate: x.standbyRate })),
    });
  }
  return out;
};
export async function getAsks(companyId: number, kind: Row<"companies">["kind"]): Promise<AskRow[]> {
  const { shares, steps } = await load(companyId), out: AskRow[] = [], db = await getDb();
  for (const x of steps) {
    if (x.status !== "open") continue;
    const sh = shares.find((s) => s.id === x.shareId)!, side = sideIn(sh, companyId)!;
    if (sh.status !== "open" || x.side === side || !sidesOf(kind).includes(side)) continue;
    const own = end(sh, side).rentalId;
    let matches: AskRow["matches"] = [];
    if (!own) {
      const link = sh.linkId ? await db.links.one({ id: sh.linkId }) : null, party = link && (link.fromId === companyId ? link.fromPartyId : link.toPartyId);
      if (party) matches = (await db.rentals.find({ companyId, contractorId: party, shareId: null, cancelledAt: null, currency: sh.currency })).map((r) => ({ id: r.id, label: `${r.code}, ${r.name}`, same: !!r.serial && r.serial.toLowerCase() === sh.serial.toLowerCase() })).sort((a, b) => Number(b.same) - Number(a.same)).map(({ id, label }) => ({ id, label }));
    }
    out.push({ stepId: x.id, shareId: sh.id, kind: x.kind, text: stepText(x, sh.currency), from: x.from, to: x.to, dayRate: x.dayRate, standbyRate: x.standbyRate, item: sh.item, serial: sh.serial, site: sh.site, company: x.company, who: x.who, at: x.at.toISOString(), note: x.note, currency: sh.currency, side, rentalId: own, matches });
  }
  return out;
}

/** Asks again, once, when a question has waited a whole day. */
export async function remindShares() {
  const db = await getDb(), clock = new Date();
  let sent = 0;
  for (const x of await db.shareSteps.find({ status: "open", remindedAt: null, at: { $lte: new Date(+clock - 86400000) } }, { sort: { id: 1 }, limit: 200 })) {
    sent += await db.transaction(async (tx) => {
      const step = await tx.shareSteps.take({ id: x.id, status: "open", remindedAt: null }, { remindedAt: clock }), sh = step && (await tx.shares.one({ id: step.shareId, status: "open" }));
      if (!step || !sh) return 0;
      const from = end(sh, step.side), mails: Mail[] = [];
      // A company that is paused does not send anything, and that includes this.
      if (!from.id || (await tx.companies.one({ id: from.id }))?.pausedAt) return 0;
      await tellOther({ tx, at: now(), on: today(), side: step.side, companyId: from.id, company: step.company, who: step.who, role: "", mail: (m) => void mails.push({ companyId: from.id, ...m }) }, sh, { key: `${step.id}:day`, tone: "yellow", title: `Still waiting for your answer: ${sh.item}`, sub: stepText(step, sh.currency), note: step.note });
      if (mails.length) await post(tx, mails);
      return 1;
    });
  }
  return sent;
}
