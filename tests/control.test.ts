import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { inflateRawSync } from "node:zlib";
import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pair } from "./pair";
import { readView, views, type ViewName } from "@/data/views";
import { accountsSheet, auditPack, companyExport, mayExport, sheet } from "@/data/export";
import { buildReport, readOptions } from "@/data/report";
import { rateOn } from "@/data/rates";
import { ahead, runsOut, spending } from "@/data/finder";
import { getRentals } from "@/data/tables";
import { searchIndex } from "@/data/search";
import { pack } from "@/lib/pack";
import { once } from "@/lib/once";
import { zip, csv } from "@/lib/zip";
import { textOf, type Block, type Table } from "@/lib/report-model";
import { confirmSecond, passSecond, startSecond } from "@/lib/second";
import { codeAt as codeOf, stepOf } from "@/lib/totp";
import { allow } from "@/lib/limits";
import { scrub } from "@/lib/faults";
import { askToConfirm } from "@/lib/confirm";
import { confirmEmail } from "@/actions/auth";
import { qr } from "@/lib/qr";
import { backup, restore } from "../scripts/lib/backup.mjs";

let x: Awaited<ReturnType<typeof pair>>;
beforeAll(async () => { x = await pair(); });
const codeAt = (key: string, at: Date) => codeOf(key, stepOf(at));
const unzip = (b: Buffer) => {
  const out: Record<string, Buffer> = {};
  for (let at = 0; b.readUInt32LE(at) === 0x04034b50;) { const size = b.readUInt32LE(at + 18), name = b.readUInt16LE(at + 26), from = at + 30 + name + b.readUInt16LE(at + 28); out[b.toString("utf8", at + 30, at + 30 + name)] = inflateRawSync(b.subarray(from, from + size)); at = from + size; }
  return out;
};
const field = async () => (await x.db.sites.one({ name: "Okun Alpha" }))!;

describe("requests", () => {
  it("are never approved by who asked, and stay within the limit of who approves", async () => {
    const ask = { siteId: (await field()).id, what: "hire", title: "Air compressor", quantity: 1, neededOn: "2027-01-05", days: 14, cost: 300_000, currency: "USD", reason: "Ours broke down" };
    const own = await x.act("dayo", "request.add", ask);
    await x.refused("dayo", "request.decide", { id: own.id, approve: true }, /yourself/);
    await x.act("tari", "request.decide", { id: own.id, approve: true });
    expect(await x.db.requests.one({ id: own.id })).toMatchObject({ status: "approved", decidedBy: "Tari Briggs" });
    await x.refused("tari", "request.decide", { id: own.id, approve: false, answer: "No" }, /already/);
    const big = await x.act("ebi", "request.add", { ...ask, cost: 2_500_001 * 100 / 100 + 99 });
    await x.refused("dayo", "request.decide", { id: big.id, approve: true }, /limit/);
    await x.refused("dayo", "request.decide", { id: big.id, approve: false }, /why not/);
    await x.refused("ebi", "request.decide", { id: big.id, approve: true }, /role/);
    await x.refused("other", "request.decide", { id: big.id, approve: true });
  });
});

describe("budgets", () => {
  it("add up hires and other bills in the budget's own money, and count nothing twice", async () => {
    const b = await x.act("dayo", "budget.save", { name: "Well 9", what: "well", amount: 10_000_000, currency: "USD", startOn: "2026-10-01" });
    const [crane] = (await getRentals((await x.as("tari")).company.id, "in")).filter((r) => r.code === "RN-1042"), lift = await x.db.invoices.one({ number: "PC-112" });
    await x.db.rentals.set({ id: crane.id }, { budgetId: b.id });
    await x.db.invoices.set({ id: lift!.id }, { budgetId: b.id });
    // 89 days at $1,450 is $129,050. ₦42,600,000 at ₦1,500 to $1 is $28,400.
    expect((await spending(crane.companyId, 1500)).get(b.id)).toMatchObject({ spent: 12_905_000 + 2_840_000, pct: 157, hires: 1, bills: 1 });
    await x.refused("other", "budget.close", { id: b.id });
    await x.refused("sola", "budget.save", { name: "Mine", what: "well", amount: 1, currency: "USD", startOn: "2026-10-01" });
    await x.db.rentals.set({ id: crane.id }, { budgetId: null }); await x.db.invoices.set({ id: lift!.id }, { budgetId: null });
  });
});

describe("stock counts", () => {
  it("change nothing until someone else approves, and keep what moved in between", async () => {
    const yard = (await x.db.sites.one({ name: "Onne yard" }))!, n = await x.act("sola", "count.start", { siteId: yard.id });
    await x.refused("dayo", "count.start", { siteId: yard.id }, /already going on/);
    const one = (await x.db.stock.find({ siteId: yard.id, onHand: { $gt: 20 } }, { sort: { id: 1 } }))[0];
    await x.act("sola", "count.save", { id: n.id, rows: [{ stockId: one.id, counted: one.onHand - 3 }], send: true });
    expect((await x.db.stock.one({ id: one.id }))!.onHand).toBe(one.onHand);
    await x.act("sola", "stock.issue", { id: one.id, quantity: 5, toSiteId: (await field()).id });
    await x.refused("sola", "count.approve", { id: n.id });
    await x.refused("other", "count.approve", { id: n.id });
    await x.act("dayo", "count.approve", { id: n.id });
    expect((await x.db.stock.one({ id: one.id }))!.onHand).toBe(one.onHand - 5 - 3);
    await x.refused("dayo", "count.approve", { id: n.id }, /not waiting/);
  });
});

describe("one company and another", () => {
  it("shows nothing of one company on any page, search or report of another", async () => {
    const s = await x.who("other"), names = /Kestrel|Ironleaf|Palmcourt|KLU-0080|KL-318|Okun|WB-51640|Tari|marlinridge/i;
    const theirs = { backload: (await x.db.backloads.one({}))!.id, contractor: (await x.db.contractors.one({}))!.id, file: (await x.db.files.one({}))!.id, bill: (await x.db.invoices.one({}))!.id } as Partial<Record<ViewName, number>>;
    for (const name of Object.keys(views) as ViewName[]) {
      if (name === "overview") continue;
      const seen = await once(() => readView(s, name, { id: theirs[name] ? String(theirs[name]) : undefined }));
      if (theirs[name]) expect(seen, name).toBeNull(); else expect(pack(seen), name).not.toMatch(names);
    }
    expect(JSON.stringify(await searchIndex(s))).not.toMatch(names);
    for (const report of ["monthly", "rentals", "statement", "money", "use", "ahead"]) expect(JSON.stringify(await buildReport(s, readOptions(s, (k) => (k === "report" ? report : null)))), report).not.toMatch(names);
    const all = unzip(await companyExport(x.db, s));
    for (const [name, data] of Object.entries(all)) expect(data.toString("utf8"), name).not.toMatch(names);
    expect(await auditPack(x.db, s, theirs.contractor!, async () => new Uint8Array())).toBeNull();
  });
  it("changes nothing of another company", async () => {
    const r = (await x.db.rentals.one({ code: "RN-1042" }))!, c = (await x.db.contractors.one({}))!, i = (await x.db.invoices.one({ number: "KL-318" }))!, st = (await x.db.stock.one({}))!, f = (await x.db.files.one({}))!, u = (await x.db.users.one({ email: "ebi@marlinridge.example" }))!;
    const before = JSON.stringify([r, c, i, st, f, u]);
    for (const [name, payload] of Object.entries({
      "rental.offhire": { id: r.id, to: "a@b.example", message: "Stop" }, "rental.extend": { id: r.id, endOn: "2027-02-01" }, "rental.returned": { id: r.id, on: "2026-12-28" }, "rental.edit": { id: r.id, name: "Mine", serial: "" }, "rental.cancel": { id: r.id, reason: "x" }, "payment.record": { invoiceId: i.id, amount: 1, paidOn: "2026-12-28" }, "invoice.void": { id: i.id, reason: "x" }, "invoice.dispute": { id: i.id, amount: 1, reason: "x" }, "stock.issue": { id: st.id, quantity: 1 }, "file.remove": { id: f.id }, "team.role": { id: u.id, role: "Viewer" }, "team.remove": { id: u.id },
    })) { const e = await x.refused("other", name, payload); expect([name, e.message]).toEqual([name, expect.stringMatching(/not found|no longer|already been removed/)]); }
    const again = await Promise.all([x.db.rentals.one({ id: r.id }), x.db.contractors.one({ id: c.id }), x.db.invoices.one({ id: i.id }), x.db.stock.one({ id: st.id }), x.db.files.one({ id: f.id }), x.db.users.one({ id: u.id })]);
    expect(JSON.stringify(again)).toBe(before);
  });
});

describe("taking data out", () => {
  it("gives a super admin everything, without secrets", async () => {
    const tari = await x.as("tari"), dayo = await x.as("dayo"), all = unzip(await companyExport(x.db, tari));
    expect(() => mayExport(dayo)).toThrow(/super admin/); mayExport(tari);
    expect(all["Hires.csv"].toString("utf8")).toContain("RN-1042"); expect(all["Hires.csv"].toString("utf8")).toContain("1450.00");
    const team = all["Team.csv"].toString("utf8");
    expect(team).toContain("ebi@marlinridge.example"); expect(team).not.toMatch(/scrypt|password/i);
    expect(team).not.toContain((await x.db.users.one({ email: "tari@marlinridge.example" }))!.passwordHash!);
  });
  it("packs one contract, and nothing of the others", async () => {
    const con = (await x.db.contractors.one({ shortName: "Kestrel" }))!, pack2 = (await auditPack(x.db, await x.as("tari"), con.id, async () => new Uint8Array([1])))!, all = unzip(pack2.data);
    expect(Object.keys(all)).toEqual(expect.arrayContaining(["Statement.pdf", "Hires.csv", "Bills.csv", "Activity log.csv"]));
    expect(all["Hires.csv"].toString("utf8")).toContain("129050.00"); expect(all["Bills.csv"].toString("utf8")).toContain("KL-318"); expect(all["Bills.csv"].toString("utf8")).not.toContain("PC-112");
  });
  it("turns formulas into text, and keeps names inside the folder", () => {
    expect(csv([["=1+1", "+A1", "@x", -5, "a,b"]])).toBe("\ufeff'=1+1,'+A1,'@x,-5,\"a,b\"\r\n");
    expect(Object.keys(unzip(zip([{ name: "../../evil.txt", data: Buffer.from("1") }, { name: "a/b.csv", data: Buffer.from("2") }, { name: "a/b.csv", data: Buffer.from("3") }])))).toEqual(["file/file/evil.txt", "a/b.csv", "a/b 2.csv"]);
    expect(sheet([{ dayRate: 145000, name: "=x" }]).toString("utf8")).toBe("\ufeffDay Rate,Name\r\n1450.00,'=x\r\n");
  });
  it("lists bills and payments for the accounts", async () => {
    const t = (await accountsSheet(x.db, await x.as("tari"), "2026-12-01", "2026-12-28")).pages[0].find((b) => b.k === "table") as Table;
    expect(t.rows.map((r) => r.map(textOf).join("|")).join("\n")).toContain("2026-12-12|Bill|KL-318|Kestrel Lifting|OK-C-014|November|44400.00|0.00|44400.00|USD|2026-12-12");
  });
  it("restores a backup exactly, and never over records", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "rigvara-backup-")), uri = process.env.MONGODB_URI!, client = await new MongoClient(uri).connect();
    try {
      const from = client.db(), to = client.db(`${from.databaseName}-back`), note = await backup(from, path.join(dir, "a"));
      await restore(to, path.join(dir, "a"));
      for (const name of Object.keys(note.collections)) expect(JSON.stringify(await to.collection(name).find({}, { sort: { _id: 1 } }).toArray()), name).toBe(JSON.stringify(await from.collection(name).find({}, { sort: { _id: 1 } }).toArray()));
      expect((note.collections as Record<string, { records: number }>).rentals.records).toBeGreaterThan(3);
      await expect(restore(to, path.join(dir, "a"))).rejects.toThrow(/already holds records/);
      await expect(restore(client.db("nothing-here"), dir)).rejects.toThrow(/not a complete backup/);
      await to.dropDatabase();
    } finally { await client.close(); await rm(dir, { recursive: true, force: true }); }
  });
});

describe("what is ahead", () => {
  it("works out this month and the next from the hires", async () => {
    const day = { startOn: "2026-12-20", endOn: "2027-01-04", returnedOn: null, cancelledAt: null, currency: "USD", dayRate: 10000, standbyRate: null, rates: [], marks: [], countLast: true, breakdownPct: 0 };
    // 20 to 31 December is 12 days, 9 of them up to the 28th. 1 to 4 January is 4 days. The late one runs on to the end of each month.
    const out = ahead([day, { ...day, startOn: "2026-12-01", endOn: "2026-12-10" }] as never, "2026-12-28");
    expect(out).toEqual([{ month: "2026-12-01", hires: 2, cost: [{ currency: "USD", amount: (12 + 31) * 10000, sure: (9 + 28) * 10000 }] }, { month: "2027-01-01", hires: 2, cost: [{ currency: "USD", amount: (4 + 31) * 10000, sure: 0 }] }]);
  });
  it("says when stock runs out only with enough to go by", async () => {
    const id = (await x.as("tari")).company.id, one = (await x.db.stock.find({ companyId: id, onHand: { $gt: 30 } }))[0], use = (n: number, on: string) => x.db.movements.add({ companyId: id, stockId: one.id, title: one.name, movement: "Issued", quantity: -n, by: "Test", at: new Date(`${on}T10:00:00Z`) });
    await x.db.stock.set({ id: one.id }, { onHand: 40 }); await x.db.movements.remove({ stockId: one.id });
    await use(20, "2026-12-05"); await use(20, "2026-12-15");
    expect((await runsOut(id, "2026-12-28")).find((r) => r.id === one.id)).toBeUndefined();
    await use(20, "2026-12-20");
    // 60 in 30 days is 2 a day, so 40 last 20 days.
    expect((await runsOut(id, "2026-12-28")).find((r) => r.id === one.id)).toMatchObject({ days: 20, on: "2027-01-17", from: 3, perWeek: 14 });
  });
  it("keeps the exchange rate of the time in reports about the past", async () => {
    await x.act("tari", "company.fx", { rate: 1600 }).catch(async () => { await x.db.rates.add({ companyId: (await x.as("tari")).company.id, on: "2026-12-28", rate: 1600, was: 1500, by: "Test" }); await x.db.companies.set({ id: (await x.as("tari")).company.id }, { fxRate: 1600 }); });
    const s = await x.as("tari");
    expect(await rateOn(s, "2026-11-30")).toBe(1500); expect(await rateOn(s, "2026-12-28")).toBe(1600);
    const words = (r: { pages: Block[][] }) => r.pages.flat().flatMap((b) => (b.k === "note" ? [b.text] : [])).join(" "), o = { report: "statement" as const, siteId: null, showIn: "USD" as const, parts: ["contractors" as const], contractorId: null };
    expect(words(await buildReport(s, { ...o, from: "2026-11-01", to: "2026-11-30" }))).toContain("₦1,500 to $1, the rate of 30 November 2026");
  });
});

describe("signing in", () => {
  it("takes each code of the second step once, and each spare code once", async () => {
    const u = async () => (await x.db.users.one({ email: "nkem@marlinridge.example" }))!;
    const { key, link } = await startSecond(x.db, await u());
    expect(link).toContain("otpauth://totp/"); expect((await u()).second).toMatchObject({ on: false });
    expect(JSON.stringify((await u()).second)).not.toContain("on\":true");
    const now = codeAt(key, new Date());
    await expect(confirmSecond(x.db, await u(), "000000")).rejects.toThrow(/not right/);
    const spare = await confirmSecond(x.db, await u(), now);
    expect(await passSecond(x.db, await u(), now)).toBe(false);
    expect(await passSecond(x.db, await u(), spare[0])).toBe(true); expect(await passSecond(x.db, await u(), spare[0])).toBe(false);
    expect(await passSecond(x.db, await u(), codeAt(key, new Date(Date.now() + 30000)))).toBe(true);
    await expect(startSecond(x.db, await u())).rejects.toThrow(/already on/);
  });
  it("confirms an address once, and holds back invites until then", async () => {
    const u = (await x.db.users.one({ email: "other@other.example" }))!;
    await x.db.users.set({ id: u.id }, { verifiedAt: null });
    // It is only asked for when the server can send email at all.
    const was = { ...process.env }; Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: "9", SMTP_USER: "a@b.example", SMTP_PASS: "x" });
    await x.refused("other", "team.invite", { name: "New Person", email: "new@other.example", role: "Viewer", siteId: null }, /confirm/i).finally(() => { for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"]) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; });
    await askToConfirm(x.db, u, u.companyId);
    const token = (await x.db.messages.find({ to: `${u.name} <${u.email}>` }, { sort: { id: -1 } }))[0].body.match(/confirm\/([\w-]+)/)![1];
    expect(await confirmEmail(token)).toMatchObject({ done: u.email }); expect(await confirmEmail(token)).toHaveProperty("error");
    await x.act("other", "team.invite", { name: "New Person", email: "new@other.example", role: "Viewer", siteId: null });
  });
  it("stops what is tried too often", async () => {
    for (let n = 0; n < 3; n++) await allow(x.db, "test:1", 3, 10);
    await expect(allow(x.db, "test:1", 3, 10)).rejects.toThrow(/too often/);
    await allow(x.db, "test:2", 3, 10);
  });
});

it("fills an empty company with sample data and takes only that out again", async () => {
  // A company that does both jobs gets both sets, without a clash of numbers.
  await x.db.companies.set({ id: x.ids.other }, { kind: "both" });
  await x.act("other", "sample.add", {}); expect(await x.db.rentals.count({ companyId: x.ids.other })).toBe(6); await x.act("other", "sample.remove", {});
  await x.db.companies.set({ id: x.ids.other }, { kind: "service" });
  await x.act("other", "sample.add", {}); await x.refused("other", "sample.add", {}, /already/); await x.refused("tari", "sample.add", {}, /records of your own/);
  const id = x.ids.other, n = async () => Promise.all([x.db.contractors.count({ companyId: id }), x.db.rentals.count({ companyId: id }), x.db.invoices.count({ companyId: id }), x.db.equipment.count({ companyId: id }), x.db.tickets.count({ companyId: id })]);
  expect(await n()).toEqual([2, 2, 1, 3, 2]);
  const own = await x.act("other", "contractor.add", { name: "Real Client", service: "Operator", contractNo: "R-1", currency: "USD", contractValue: 0 });
  await x.act("other", "sample.remove", {});
  expect(await n()).toEqual([1, 0, 0, 0, 0]); expect(await x.db.contractors.one({ id: own.id })).toBeTruthy();
});
it("keeps people, numbers and links out of what is written down about a fault", () => {
  expect(scrub('Cannot read "Kestrel" of ada@x.example at https://a.b/c 12345')).toBe("Cannot read [text] of [email] at [link] #");
});
it("draws a QR code with its three corners", () => {
  const { d, size } = qr("https://example.test/inventory?id=1");
  expect(size).toBeGreaterThan(20); expect(d.startsWith("M0 0h7v1h-7z")).toBe(true); expect(d).toContain(`M${size - 7} 0h7v1h-7z`);
});
afterAll(async () => {});
