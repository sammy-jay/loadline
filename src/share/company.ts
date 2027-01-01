import type { DB, Row } from "@/db";
import type { CompanyKind, Side } from "@/db/schema";
import type { Ctx } from "@/actions/engine";
import { Refuse } from "@/actions/refuse";
import { tokenId } from "@/lib/passwords";
import { KINDS, other, sidesOf } from "@/lib/sides";
import { firstWord } from "@/lib/format";
import { touch } from "@/actions/touch";
import { sideIn, termsOf, type Actor, type ShareRow } from "./engine";

export const actorOf = (c: Ctx, side: Side): Actor => ({ tx: c.tx, at: c.at, on: c.on, side, companyId: c.companyId, company: c.s.company.name, who: c.s.user.name, role: c.s.user.role, mail: c.mail });

/** The shared record of one of our own hires, while it is shared. */
export async function shareOf(c: Pick<Ctx, "tx" | "companyId">, r: Row<"rentals">): Promise<ShareRow | null> {
  const sh = r.shareId ? await c.tx.shares.one({ id: r.shareId, status: "open" }) : null;
  return sh && sideIn(sh, c.companyId) ? sh : null;
}
/** Until the other side has agreed to the start, the shared record follows the hire it was made from. */
export async function mirror(c: Ctx, sh: ShareRow, rentalId: number) {
  const r = (await c.tx.rentals.one({ id: rentalId, companyId: c.companyId }))!;
  const site = r.siteId ? c.s.sites.find((x) => x.id === r.siteId)?.name ?? "" : sh.site;
  await c.tx.shares.set({ id: sh.id }, { item: r.name, serial: r.serial, waybill: r.waybill, site, startOn: r.startOn, endOn: r.endOn, offOn: r.returnedOn, dayRate: r.dayRate, standbyRate: r.standbyRate, rates: r.rates, marks: r.marks });
  const open = await c.tx.shareSteps.one({ shareId: sh.id, kind: "start", status: "open" });
  if (open && open.side === r.side && (open.from !== r.startOn || open.to !== r.endOn || open.dayRate !== r.dayRate || open.standbyRate !== r.standbyRate)) await c.tx.shareSteps.set({ id: open.id }, { from: r.startOn, to: r.endOn, dayRate: r.dayRate, standbyRate: r.standbyRate });
}

/** Puts a shared hire into the books of the company that has no record of it yet. */
export async function bookIn(tx: DB, sh: ShareRow, side: Side, companyId: number, partyId: number, siteId: number | null) {
  const all = await tx.rentals.find({ companyId }), top = all.reduce((n, r) => Math.max(n, +(r.code.match(/^RN-(\d+)$/)?.[1] ?? 0)), 1000);
  const gear = side === "out" && sh.serial ? await tx.equipment.one({ companyId, serial: sh.serial, retiredAt: null }) : null;
  const name = sh.item.split(",")[0], r = await tx.rentals.add({ ...termsOf(sh), companyId, side, contractorId: partyId, code: `RN-${String(top + 1).padStart(4, "0")}`, name: sh.item, shortName: name.length > 16 ? firstWord(name) : name, serial: sh.serial, waybill: sh.waybill, currency: sh.currency, siteId, equipmentId: gear?.id ?? null, shareId: sh.id });
  await tx.shares.set({ id: sh.id }, side === "in" ? { inRentalId: r.id } : { outRentalId: r.id });
  return r;
}
/** Ties a hire that was there already to the shared one. */
export async function match(tx: DB, sh: ShareRow, side: Side, companyId: number, rentalId: number, partyId: number) {
  const r = await tx.rentals.one({ id: rentalId, companyId });
  if (!r || r.contractorId !== partyId || r.cancelledAt) throw new Refuse("This hire was not found");
  if (r.shareId) throw new Refuse(`${r.code} is already shared`);
  if (r.currency !== sh.currency) throw new Refuse(`${r.code} is in another currency`);
  await tx.rentals.set({ id: r.id }, { shareId: sh.id });
  await tx.shares.set({ id: sh.id }, side === "in" ? { inRentalId: r.id } : { outRentalId: r.id });
  return r;
}

/** Looks up what a link is for. Null once it is too old or the sharing stopped. */
export async function readKey(db: DB, token: string) {
  const key = /^[\w-]{20,100}$/.test(token) ? await db.shareKeys.one({ id: tokenId(token), expiresAt: { $gt: new Date() } }) : null;
  const link = key && (await db.links.one({ id: key.linkId }));
  if (!key || !link || link.status === "declined" || link.status === "stopped") return null;
  const share = key.shareId ? await db.shares.one({ id: key.shareId }) : null;
  return { key, link, share };
}

/** The second company says yes too. Only now are the two connected, and the hires shared so far show up in its books. */
export async function acceptLink(tx: DB, token: string, me: { companyId: number; name: string; kind: CompanyKind; userId: number; who: string; role: string; at: Date }, partyId: number | null) {
  const found = await readKey(tx, token);
  if (!found) throw new Refuse("This link has expired. Ask for a new one.");
  const { link } = found, side = other(link.fromSide);
  if (link.status === "open") throw new Refuse(link.toId === me.companyId ? `You are already connected to ${link.fromName}` : "This link was already used");
  if (link.fromId === me.companyId) throw new Refuse("This invitation came from your own company. Send it to the other company.");
  if (!sidesOf(me.kind).includes(side)) throw new Refuse(`${link.fromName} wants to connect as your ${side === "in" ? "contractor" : "client"}, but ${me.name} is set up as "${KINDS[me.kind].title}". Change that in Settings first.`);
  const old = (await tx.links.find({ status: "open" })).find((l) => (l.fromId === me.companyId && l.toId === link.fromId && l.fromSide === side) || (l.toId === me.companyId && l.fromId === link.fromId && l.fromSide === link.fromSide));
  if (old) throw new Refuse(`You are already connected to ${link.fromName}`);
  const asker = await tx.contractors.one({ id: link.fromPartyId, companyId: link.fromId });
  let party = partyId ? await tx.contractors.one({ id: partyId, companyId: me.companyId }) : null;
  if (partyId && (!party || party.side !== side || party.linkId)) throw new Refuse("This record cannot be connected");
  party ??= await tx.contractors.add({ companyId: me.companyId, side, name: link.fromName, shortName: firstWord(link.fromName), service: side === "in" ? "Hires out equipment" : "Client", contractNo: asker?.contractNo ?? "", currency: asker?.currency ?? "USD" });
  if (!(await tx.links.take({ id: link.id, status: "invited" }, { status: "open", toId: me.companyId, toName: me.name, toPartyId: party.id, openedAt: me.at }))) throw new Refuse("This link was already used");
  await tx.contractors.set({ id: party.id }, { linkId: link.id });
  for (const sh of await tx.shares.find({ linkId: link.id })) {
    const now = { ...sh, ...(side === "in" ? { inId: me.companyId, inName: me.name } : { outId: me.companyId, outName: me.name }), guest: null };
    await tx.shares.set({ id: sh.id }, side === "in" ? { inId: me.companyId, inName: me.name, guest: null } : { outId: me.companyId, outName: me.name, guest: null });
    if (sh.agreed && sh.status === "open") await bookIn(tx, now, side, me.companyId, party.id, null);
  }
  const say = (companyId: number, title: string, who: string, whoSub: string, entityId: number) => tx.activity.add({ companyId, at: me.at, who, whoSub, title, sub: "Shared hires", short: title, after: "Connected", kind: "added", area: "Contractors", entity: "contractor", entityId });
  await say(me.companyId, `Connected to ${link.fromName}`, me.who, me.role, party.id);
  await touch(tx, link.fromId, { by: null, who: me.name, entity: "contractor", entityId: link.fromPartyId });
  await say(link.fromId, `${me.name} is connected`, me.who, me.name, link.fromPartyId);
  await tx.alerts.put({ companyId: link.fromId, key: `event:link:${link.id}` }, { kind: "shared", title: `${me.name} accepted your invitation`, sub: "Hires you share with them now show up in their own account.", href: `/contractors/${link.fromPartyId}`, tone: "blue", siteId: null, event: true, by: null, at: new Date() });
  return { partyId: party.id, name: link.fromName };
}
