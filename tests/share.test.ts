import { beforeAll, describe, expect, it } from "vitest";
import { pair } from "./pair";
import { readKey } from "@/share/company";
import { hireCost } from "@/lib/hire";
import { getAsks, getShares, remindShares } from "@/data/share";
import { getRentals } from "@/data/tables";
import { once } from "@/lib/once";
import { answerAsGuest } from "@/share/guest";

let x: Awaited<ReturnType<typeof pair>>, mine: number, theirs: number, party: number, marlin: number;
const TODAY = "2026-12-28";
beforeAll(async () => {
  x = await pair(); marlin = (await x.as("tari")).company.id;
  party = (await x.act("tari", "contractor.add", { name: "Crestline Lifting", service: "Cranes", contractNo: "C-77", currency: "USD", contractValue: 0 })).id;
  mine = (await x.act("tari", "rental.add", { name: "Mobile crane, 60 t", contractorId: party, serial: "MC-60", startOn: "2026-12-01", endOn: "2026-12-20", currency: "USD", dayRate: 100000, standbyRate: 60000, note: "Our limit is 120000" })).id;
});
const step = (kind: string) => x.db.shareSteps.find({ status: "open" }).then((s) => s.find((y) => y.kind === kind)!);
const both = async () => { const [a, b] = [await x.db.rentals.one({ id: mine }), await x.db.rentals.one({ id: theirs })]; return [hireCost(a!, TODAY), hireCost(b!, TODAY)]; };

describe("a hire two companies share", () => {
  it("sends a link, which works without an account and shows one hire only", async () => {
    await x.act("tari", "share.start", { rentalId: mine, email: "sam@crestline.example", who: "Sam Reed" });
    const token = await x.linkIn("sam@crestline.example"), found = await readKey(x.db, token);
    expect(found!.share).toMatchObject({ item: "Mobile crane, 60 t", agreed: false, guest: { email: "sam@crestline.example" } });
    expect(JSON.stringify(found)).not.toMatch(/120000/);
    expect(await readKey(x.db, token.slice(0, -1) + "x")).toBeNull();
  });
  it("lets the person with the link disagree, and the owner of the hire change it until it is agreed", async () => {
    const token = await x.linkIn("sam@crestline.example"), s = await step("start");
    await answerAsGuest(token, { stepId: s.id, agree: false, name: "Sam Reed", reason: "The rate is 1,100" });
    expect(await x.db.shareSteps.one({ id: s.id })).toMatchObject({ status: "disagreed", answerWho: "Sam Reed", reason: "The rate is 1,100" });
    await expect(answerAsGuest(token, { stepId: s.id, agree: true, name: "Sam Reed" })).rejects.toThrow(/already answered/);
  });
  it("connects the two companies once both said yes, and only the right kind of company", async () => {
    await x.act("tari", "share.stop", { id: (await x.db.shares.one({}))!.id });
    await x.act("tari", "share.start", { rentalId: mine });
    const token = await x.linkIn("sam@crestline.example");
    await x.refused("tari", "link.accept", { token }, /your own company/);
    await x.act("crest", "link.accept", { token });
    await x.refused("other", "link.accept", { token }, /already used/);
    const client = (await x.db.contractors.one({ companyId: x.ids.crest }))!;
    expect(client).toMatchObject({ name: "Marlin Ridge Energy", side: "out" });
    expect((await x.db.contractors.one({ id: party }))!.linkId).toBe(client.linkId);
  });
  it("puts the hire in the other company's books when they agree to the start", async () => {
    const asks = await once(() => getAsks(x.ids.crest, "service"));
    expect(asks).toHaveLength(1);
    expect(asks[0]).toMatchObject({ kind: "start", side: "out", rentalId: null });
    const gear = (await x.act("crest", "equipment.save", { name: "Mobile crane, 60 t", serial: "MC-60", dayRate: 100000, currency: "USD" })).id;
    theirs = (await x.act<{ rentalId: number }>("crest", "share.answer", { stepId: asks[0].stepId, agree: true })).rentalId;
    expect(await x.db.rentals.one({ id: theirs })).toMatchObject({ companyId: x.ids.crest, side: "out", dayRate: 100000, note: null, siteId: null, equipmentId: gear });
    const [a, b] = await both();
    expect(a).toEqual(b); expect(a).toMatchObject({ days: 28, cost: 2800000 });
  });
  it("changes nothing by itself once agreed: the other side is asked", async () => {
    await x.act("crest", "rental.days", { id: theirs, type: "standby", from: "2026-12-10", to: "2026-12-14" });
    expect((await x.db.rentals.one({ id: theirs }))!.marks).toEqual([]);
    await x.refused("crest", "share.answer", { stepId: (await step("standby")).id, agree: true }, /has to answer/);
    await x.act("tari", "share.answer", { stepId: (await step("standby")).id, agree: true });
    const [a, b] = await both();
    expect(a).toEqual(b); expect(a).toMatchObject({ days: 28, standby: 5, cost: 23 * 100000 + 5 * 60000 });
  });
  it("disagrees on the last day, settles it, and ends with the same days and cost on both sides", async () => {
    await x.act("tari", "rental.offhire", { id: mine, message: "We finished on the 20th", on: "2026-12-20" });
    expect((await x.db.rentals.one({ id: mine }))!.returnedOn).toBeNull();
    await x.act("crest", "share.answer", { stepId: (await step("offhire")).id, agree: false, reason: "It left site on the 22nd", from: "2026-12-22" });
    await x.act("tari", "share.answer", { stepId: (await step("offhire")).id, agree: true });
    const [a, b] = await both();
    expect(a).toEqual(b); expect(a.days).toBe(22);
    expect((await x.db.rentals.one({ id: theirs }))!.returnedOn).toBe("2026-12-22");
    // Six days it would have gone on charging. Written down because it was agreed.
    expect(await x.db.results.find({ companyId: marlin })).toMatchObject([{ kind: "late", amount: 600000 }]);
    const said = (await once(() => getShares(marlin))).get(mine)!.steps.map((s) => [s.kind, s.status]);
    expect(said).toEqual([["offhire", "agreed"], ["offhire", "answered"], ["standby", "agreed"], ["start", "agreed"]]);
  });
  it("answers a question only once when two people answer together", async () => {
    await x.act("tari", "rental.days", { id: mine, type: "breakdown", from: "2026-12-05", to: "2026-12-05" });
    const s = await step("breakdown"), all = await Promise.allSettled([1, 2, 3].map(() => x.act("crest", "share.answer", { stepId: s.id, agree: true })));
    expect(all.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
  it("reminds the other side after a day, once", async () => {
    await x.act("crest", "rental.rate", { id: theirs, from: "2026-12-15", dayRate: 110000 }).catch(() => null);
    const r = (await x.act("tari", "rental.add", { name: "Winch", contractorId: party, serial: "W-1", startOn: "2026-12-20", endOn: "2027-01-10", currency: "USD", dayRate: 5000 })).id;
    await x.act("tari", "share.start", { rentalId: r });
    await x.db.shareSteps.set({ shareId: (await x.db.rentals.one({ id: r }))!.shareId!, kind: "start" }, { at: new Date(Date.now() - 2 * 86400000) });
    expect(await remindShares()).toBe(1); expect(await remindShares()).toBe(0);
    expect((await x.db.alerts.find({ companyId: x.ids.crest })).some((a) => /Still waiting/.test(a.title))).toBe(true);
  });
});

describe("what stays private", () => {
  it("lets no other company read, answer, stop or end a shared hire", async () => {
    const r = (await x.db.rentals.find({ companyId: marlin })).find((y) => y.name === "Winch")!, s = (await x.db.shareSteps.one({ shareId: r.shareId! }))!;
    for (const [name, payload] of [["share.answer", { stepId: s.id, agree: true }], ["share.withdraw", { stepId: s.id }], ["share.remind", { stepId: s.id }], ["share.stop", { id: r.shareId }], ["rental.returned", { id: r.id, on: TODAY }], ["rental.days", { id: r.id, type: "standby", from: TODAY }], ["share.start", { rentalId: r.id }]] as const) expect((await x.refused("other", name, payload)).status).toBe(404);
    expect(await once(() => getAsks(x.ids.other, "both"))).toEqual([]);
    expect((await once(() => getShares(x.ids.other))).size).toBe(0);
    // The partner only reaches its own copy, never the record it came from.
    expect((await x.refused("crest", "rental.edit", { id: r.id, name: "Mine now", serial: "" })).status).toBe(404);
  });
  it("never writes the private note, budget or price to buy on the other side", async () => {
    await x.act("tari", "rental.edit", { id: mine, name: "Mobile crane, 60 t", serial: "MC-60", note: "SECRET-NOTE", buyPrice: 777777 });
    const far = JSON.stringify([await x.db.rentals.find({ companyId: x.ids.crest }), await x.db.activity.find({ companyId: x.ids.crest }), await x.db.shares.find({}), await x.db.shareSteps.find({}), await x.db.alerts.find({ companyId: x.ids.crest })]);
    expect(far).not.toMatch(/SECRET-NOTE|777777|Our limit/);
  });
  it("keeps both copies after sharing stops, and lets each change its own again", async () => {
    const sh = (await x.db.rentals.one({ id: mine }))!.shareId!;
    await x.act("crest", "share.stop", { id: sh });
    expect(await once(() => getRentals(x.ids.crest, "out"))).toHaveLength(1);
    await x.act("tari", "rental.days", { id: mine, type: "working", from: "2026-12-10", to: "2026-12-14" });
    const [a, b] = await both();
    expect(a.standby).toBe(0); expect(b.standby).toBe(5);
  });
});
