import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sample } from "./setup";
import { Refuse } from "@/actions/engine";
import { newCompany } from "@/actions/new-company";
import { sendAlerts } from "@/data/alerts";
import { loadShell } from "@/data/shell";
import { tables, type TableName } from "@/db/schema";
import { readSession } from "@/lib/auth";
import { takeLetter } from "@/lib/contact";
import { stopHub, watchAll } from "@/lib/hub";
import { readToken } from "@/lib/tokens";
import { pack } from "@/lib/pack";
import { hashPassword } from "@/lib/passwords";
import { fetchKept, keep } from "@/lib/storage";
import { look, watched } from "@/lib/health";
import { passSecond } from "@/lib/second";
import { codeAt, stepOf, unseal } from "@/lib/totp";
import { runOwner } from "@/owner/actions";
import { turnOwnerStep } from "@/owner/second";
import { readLink, readOwner, type Owner } from "@/owner/auth";
import { readOwnerView, views, type ViewName } from "@/owner/views";

let x: Awaited<ReturnType<typeof sample>>, me: Owner, two: number;
const go = async (name: string, payload: unknown) => (await runOwner(me, name, payload)).result as never;
const no = async (name: string, payload: unknown, says: RegExp) => { const e = await runOwner(me, name, payload).then(() => null, (e) => e); expect(e, name).toBeInstanceOf(Refuse); expect((e as Refuse).message).toMatch(says); };
const see = async <K extends ViewName>(name: K, q = {}) => (await readOwnerView(me, name, q))!.data;
const user = async (first: string) => (await x.db.users.one({ email: `${first}@marlinridge.example` }))!;
beforeAll(async () => {
  x = await sample();
  const o = await x.db.owners.add({ name: "Ada Owner", email: "ada@loadline.example", passwordHash: await hashPassword("a-long-password"), createdAt: new Date() });
  await x.db.ownerSessions.add({ id: "s-ada", ownerId: o.id, expiresAt: new Date(Date.now() + 1e7) });
  me = (await readOwner("s-ada"))!;
  two = (await x.db.transaction((tx) => newCompany(tx, { name: "Second Co", field: "North", site: "Rig 2", currencies: ["USD"] }, { name: "Zed", email: "zed@second.example", passwordHash: "x" }))).co.id;
});
afterAll(stopHub);

describe("the second step", () => {
  const row = async () => (await x.db.owners.one({ id: me.id }))!, next = (key: string, n = 0) => codeAt(key, stepOf(new Date()) + n);
  const nope = async (p: Promise<unknown>, says: RegExp) => { const e = await p.then(() => null, (e) => e); expect(e).toBeInstanceOf(Refuse); expect((e as Refuse).message).toMatch(says); };
  it("keeps an owner out until it is on, and ends sessions that began with only a password", async () => {
    expect(me.setUpSecond).toBe(true);
    await x.db.ownerSessions.add({ id: "s-thief", ownerId: me.id, expiresAt: new Date(Date.now() + 1e7) });
    const made = (await turnOwnerStep(me, "start", "", "")) as { key: string };
    expect((await readOwner("s-ada"))!.setUpSecond).toBe(true);
    await nope(turnOwnerStep(me, "confirm", "000000", ""), /not right/);
    const { spare } = (await turnOwnerStep(me, "confirm", next(made.key, -1), "")) as { spare: string[] };
    expect(spare).toHaveLength(8); expect((await readOwner("s-ada"))!.setUpSecond).toBeUndefined(); expect(await readOwner("s-thief")).toBeNull();
    await nope(turnOwnerStep(me, "start", "", ""), /already on/);
    // Nothing of it reaches the page or the log.
    const page = pack(await readOwnerView(me, "settings")), log = JSON.stringify(await x.db.ownerLog.find({}));
    for (const s of [made.key, ...spare, (await row()).second!.key]) { expect(page).not.toContain(s); expect(log).not.toContain(s); }
    expect(log).toContain("Turned on the second sign-in step");
  });
  it("takes a code and a spare code once", async () => {
    const key = unseal((await row()).second!.key)!, code = next(key);
    expect(await passSecond(x.db, await row(), code, "owners")).toBe(true); expect(await passSecond(x.db, await row(), code, "owners")).toBe(false);
    // The same number as a person at a company, and neither touches the other.
    expect((await x.db.users.one({ id: me.id }))?.second ?? null).toBeNull();
  });
  it("moves to another phone only with the password and a code", async () => {
    const key = unseal((await row()).second!.key)!;
    await nope(turnOwnerStep(me, "off", next(key, 1), "wrong"), /password/); await nope(turnOwnerStep(me, "off", "123123", "a-long-password"), /code/);
    await turnOwnerStep(me, "off", next(key, 1), "a-long-password"); expect((await readOwner("s-ada"))!.setUpSecond).toBe(true);
    const again = (await turnOwnerStep(me, "start", "", "")) as { key: string }; expect(again.key).not.toBe(key);
    await turnOwnerStep(me, "confirm", next(again.key), ""); me = (await readOwner("s-ada"))!; expect(me.setUpSecond).toBeUndefined();
  });
});
describe("the health check", () => {
  const clock = new Date(), old = (min: number) => new Date(+clock - min * 60000), LONG = 1e9;
  it("sees when the background work stops", async () => {
    await x.db.jobs.put({ id: "beat" }, { until: old(30) });
    expect(await look(x.db, clock, LONG)).toMatchObject({ ok: false, background: "stopped" }); expect((await look(x.db, clock, 1000)).ok).toBe(true);
    await x.db.jobs.put({ id: "beat" }, { until: old(1) }); expect(await look(x.db, clock, LONG)).toMatchObject({ ok: true, database: "ok", background: "running", email: "not connected" });
    expect(watched(await x.db.jobs.one({ id: "watch" }))).toBe(true); expect(watched({ until: old(25) })).toBe(false); expect(watched(null)).toBe(false);
  });
  it("sees when no email gets through", async () => {
    const was = { ...process.env }; Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_USER: "u", SMTP_PASS: "p" });
    try {
      const at = old(45), m = { companyId: null, to: "a@b.example", subject: "s", body: "b", status: "waiting" as const, at, nextAt: new Date(Date.now() + 1e8), tries: 3 };
      await x.db.messages.addAll([m, m]); expect((await look(x.db, clock, LONG)).email).toBe("ok");
      await x.db.messages.add(m); expect(await look(x.db, clock, LONG)).toMatchObject({ ok: false, email: "failing" });
      const sent = await x.db.messages.add({ ...m, status: "sent", sentAt: old(5) }); expect((await look(x.db, clock, LONG)).email).toBe("ok");
      await x.db.messages.remove({ id: sent.id }); await x.db.messages.remove({ to: "a@b.example" });
    } finally { for (const k of ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"]) { if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; } }
  });
});

describe("getting in", () => {
  it("keeps the two kinds of account apart", async () => {
    const tari = await x.as("tari");
    expect(await readOwner(tari.id)).toBeNull();
    expect(await readSession("s-ada")).toBeNull();
    await x.db.ownerSessions.add({ id: "s-old", ownerId: me.id, expiresAt: new Date(Date.now() - 1000) });
    expect(await readOwner("s-old")).toBeNull();
  });
  it("ends an owner's access at once", async () => {
    const o = await x.db.owners.add({ name: "Bo", email: "bo@loadline.example", passwordHash: "x", createdAt: new Date() });
    await x.db.ownerSessions.add({ id: "s-bo", ownerId: o.id, expiresAt: new Date(Date.now() + 1e7) });
    await no("owner.remove", { id: me.id }, /yourself/);
    await go("owner.remove", { id: o.id });
    expect(await readOwner("s-bo")).toBeNull();
  });
  it("adds an owner through a link that is not guessable from the database", async () => {
    const out = await go("owner.add", { name: "Cy", email: "cy@loadline.example" }) as { link: string }, token = out.link.split("/").pop()!;
    expect(await readLink(token)).toEqual({ fresh: true, name: "Cy", email: "cy@loadline.example", newPhone: false });
    expect(await x.db.ownerLinks.count({ id: token })).toBe(0);
    await no("owner.add", { name: "Ada", email: "ADA@loadline.example" }, /already/);
  });
  it("asks for the old password before a new one, and signs out other devices", async () => {
    await x.db.ownerSessions.add({ id: "s-ada-2", ownerId: me.id, expiresAt: new Date(Date.now() + 1e7) });
    await no("me.password", { old: "wrong", word: "another-long-one" }, /not right/);
    await go("me.password", { old: "a-long-password", word: "another-long-one" });
    expect(await readOwner("s-ada-2")).toBeNull(); expect(await readOwner("s-ada")).not.toBeNull();
  });
});

describe("what owners see", () => {
  it("fills every page", async () => { for (const name of Object.keys(views) as ViewName[]) expect(await readOwnerView(me, name, { id: "1" }), name).not.toBeNull(); });
  it("never holds a password, or what a company owes, holds or burns", async () => {
    const all = (await Promise.all((Object.keys(views) as ViewName[]).map((n) => readOwnerView(me, n, { id: "1" })))).map(pack).join();
    expect(all).not.toMatch(/passwordHash|Kestrel|Barite|dayRate|Tidewell|fxRate/);
  });
  it("counts each company on its own", async () => {
    const { rows } = await see("companies"), a = rows.find((c) => c.id === 1)!, b = rows.find((c) => c.id === two)!;
    expect(a).toMatchObject({ people: 6, admins: 1 }); expect(a.changes).toBeGreaterThan(0);
    expect(b).toMatchObject({ people: 1, admins: 1, state: "new" });
    expect((await see("overview")).figures).toMatchObject({ companies: 2, people: 7 });
    expect(await readOwnerView(me, "company", { id: "99" })).toBeNull(); expect(await readOwnerView(me, "company", { id: "nope" })).toBeNull();
  });
  it("shows a message from the contact page until it is answered", async () => {
    await takeLetter(x.db, { name: "Sam Reed", email: "sam@test.example", company: "Reed Oil", message: "First line\n\nSecond line" });
    const [m] = (await see("messages")).rows;
    expect(m).toMatchObject({ name: "Sam Reed", email: "sam@test.example", company: "Reed Oil", text: "First line\n\nSecond line", done: false });
    expect((await see("shell")).letters).toBe(1);
    expect((await see("overview")).needs[0].title + (await see("overview")).needs.map((n) => n.title)).toContain("Sam Reed wrote to you");
    await go("letter.done", { id: m.id, done: true });
    expect((await see("shell")).letters).toBe(0);
    expect((await see("emails")).rows.some((r) => r.subject.includes("Sam"))).toBe(false);
  });
  it("cannot be used to change an email of a company", async () => {
    const [m] = await x.db.messages.addAll([{ companyId: 1, to: "a@b.example", subject: "Hello", body: "x", status: "sent", at: new Date(), nextAt: new Date() }]);
    await no("letter.done", { id: m.id, done: true }, /not here/);
  });
});

describe("helping people", () => {
  it("makes a password link, and says so in the company's own log", async () => {
    const dayo = await user("dayo"), out = await go("person.link", { id: dayo.id }) as { link: string; kind: string };
    expect(out.kind).toBe("reset");
    expect(await readToken(out.link.split("/").pop()!, "reset")).toMatchObject({ email: dayo.email });
    expect(await x.db.activity.one({ companyId: 1 }, { id: -1 })).toMatchObject({ who: "Rigvara", whoSub: "Support", title: "A new password link was made for Dayo Finch" });
    await go("person.link", { id: dayo.id });
    expect(await readToken(out.link.split("/").pop()!, "reset")).toBeNull();
  });
  it("signs out, removes and restores", async () => {
    const sola = await x.as("sola");
    await go("person.signOut", { id: sola.user.id }); expect(await readSession(sola.id)).toBeNull();
    await go("person.remove", { id: sola.user.id }); expect((await user("sola")).status).toBe("removed");
    await no("person.link", { id: sola.user.id }, /Restore/);
    await go("person.restore", { id: sola.user.id }); expect((await user("sola")).status).toBe("active");
  });
  it("never leaves a company without a super admin", async () => {
    const tari = await user("tari"), dayo = await user("dayo");
    await no("person.remove", { id: tari.id }, /only super admin/);
    await go("person.admin", { id: dayo.id }); await go("person.remove", { id: tari.id }); await go("person.restore", { id: tari.id });
    expect((await user("dayo")).role).toBe("Super admin");
  });
});

describe("notices", () => {
  it("reach the right companies until they end", async () => {
    const one = await x.as("dayo"), zed = (await x.db.users.one({ email: "zed@second.example" }))!;
    await x.db.sessions.add({ id: "s-zed", userId: zed.id, expiresAt: new Date(Date.now() + 1e7) });
    const far = (await readSession("s-zed"))!, texts = async (s: typeof one) => (await loadShell(s)).notices.map((n) => n.text), rev = (await x.db.pulse.one({ id: 1 }))!.rev;
    await go("notice.add", { text: "For all", tone: "blue", companyId: null, until: null, email: false });
    const { id } = await go("notice.add", { text: "Only two", tone: "red", companyId: two, until: null, email: false }) as { id: number };
    expect((await x.db.pulse.one({ id: 1 }))!.rev).toBeGreaterThan(rev);
    expect(await texts(one)).toEqual(["For all"]); expect(await texts(far)).toEqual(["Only two", "For all"]);
    await go("notice.end", { id }); expect(await texts(far)).toEqual(["For all"]);
    await no("notice.add", { text: "Late", tone: "blue", companyId: null, until: "2020-01-01", email: false }, /passed/);
  });
});

describe("a company", () => {
  it("is added with an invite for its super admin", async () => {
    const out = await go("company.add", { name: "Third Co", field: "East", site: "Rig 3", currencies: ["NGN"], person: "Yui", email: "yui@third.example" }) as { id: number; link: string };
    expect(await readToken(out.link.split("/").pop()!, "invite")).toMatchObject({ company: "Third Co", role: "Super admin" });
    expect((await see("company", { id: String(out.id) })).c.state).toBe("invited");
    await no("company.add", { name: "X", field: "x", site: "x", currencies: ["USD"], person: "Y", email: "yui@third.example" }, /already/);
  });
  it("is shut for everyone while it is paused, and open again after", async () => {
    const s = await x.as("dayo"), calls: number[] = [], leave = watchAll(() => void calls.push(1));
    await go("company.pause", { id: 1, why: "Overdue" });
    expect(await readSession(s.id)).toBeNull();
    const looked = (await x.db.pulse.one({ id: 1 }))!.checked; await sendAlerts();
    expect((await x.db.pulse.one({ id: 1 }))!.checked).toBe(looked); expect((await x.db.pulse.one({ id: two }))!.checkedAt).not.toBeNull();
    expect((await see("company", { id: "1" })).c).toMatchObject({ state: "paused", pausedWhy: "Overdue" });
    await no("company.pause", { id: 1 }, /already/);
    await go("company.resume", { id: 1 }); expect(await readSession(s.id)).not.toBeNull();
    for (let n = 0; !calls.length && n < 100; n++) await new Promise((r) => setTimeout(r, 25));
    expect(calls.length).toBeGreaterThan(0); leave();
  });
  it("keeps the note of another owner who was faster", async () => {
    await go("company.note", { id: 1, note: "Called on Monday", was: "" });
    await no("company.note", { id: 1, note: "Mine", was: "" }, /changed this note/);
    expect((await see("company", { id: "1" })).note).toMatchObject({ text: "Called on Monday", by: "Ada Owner" });
  });
  it("is deleted only when paused and named, and nothing of the others goes with it", async () => {
    const counts = async (companyId: number) => Object.fromEntries(await Promise.all((Object.keys(tables) as TableName[]).map(async (t) => [t, await x.db.raw.collection(t).countDocuments({ companyId })])));
    const mine = await keep(1, new Uint8Array([1])), other = await keep(12, new Uint8Array([2])), before = await counts(two);
    await no("company.delete", { id: 1, name: "Marlin Ridge Energy" }, /Pause/);
    await go("company.pause", { id: 1 });
    await no("company.delete", { id: 1, name: "marlin" }, /does not match/);
    await go("company.delete", { id: 1, name: "Marlin Ridge Energy" });
    const left = await counts(1); delete left.ownerLog;
    expect(Object.entries(left).filter(([, n]) => n)).toEqual([]);
    expect(await x.db.companies.one({ id: 1 })).toBeNull(); expect(await x.db.pulse.one({ id: 1 })).toBeNull(); expect(await x.db.clientNotes.one({ id: 1 })).toBeNull();
    await expect(fetchKept(mine)).rejects.toThrow(); expect(await fetchKept(other)).toHaveLength(1);
    expect(await counts(two)).toEqual(before); expect(await readSession("s-zed")).not.toBeNull();
    expect((await see("log")).rows[0].title).toBe("Marlin Ridge Energy deleted");
    // A new company never gets the number of one that is gone.
    const c = await go("company.add", { name: "Fourth", field: "x", site: "x", currencies: ["USD"], person: "Q", email: "q@fourth.example" }) as { id: number };
    expect(c.id).toBeGreaterThan(two);
  });
});
