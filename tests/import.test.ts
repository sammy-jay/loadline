import { beforeAll, expect, it } from "vitest";
import { eq, sample, t } from "./setup";
import { FIELDS, matchColumns } from "@/lib/import";
import { checkedImport, getImport } from "@/data/imports";
import { plainXlsx, readSheet } from "@/lib/read-sheet";
import type { ImportKind } from "@/db/schema";

let x: Awaited<ReturnType<typeof sample>>, company: number, id: number;
beforeAll(async () => { x = await sample(); company = (await x.as("tari")).company.id; [{ id }] = await x.db.select({ id: t.imports.id }).from(t.imports); });
const all = async () => (await x.db.select().from(t.stock).where(eq(t.stock.companyId, company))).map(({ changedAt, changedBy, changeNote, ...s }) => s).sort((a, b) => a.id - b.id);

it("finds the rows that need a fix in the sample file", async () => {
  const { rows } = await checkedImport(company, (await getImport(company, id))!);
  const n = (s: string) => rows.filter((r) => r.state === s).length;
  expect([n("ready"), n("exists"), n("fix")]).toEqual([231, 5, 12]);
});
it("imports the ready rows, then the fixed ones, and undoes all of it", async () => {
  const before = await all();
  await x.refused("nkem", "import.apply", { id }, /cannot import/);
  expect(await x.act("tari", "import.apply", { id })).toMatchObject({ added: 231, updated: 5, left: 12 });
  const { rows } = await checkedImport(company, (await getImport(company, id))!);
  const fixes = rows.filter((r) => r.problem?.suggest).map((r) => ({ row: r.row, field: r.problem!.field, value: r.problem!.suggest! }));
  expect(fixes.length).toBeGreaterThan(0);
  await x.act("tari", "import.fix", { id, fixes });
  const again = await x.act("tari", "import.apply", { id }) as { added: number; left: number };
  expect(again.added).toBeGreaterThan(0);
  expect(again.left).toBe(12 - again.added);
  expect((await all()).length).toBe(before.length + 231 + again.added);
  await x.act("tari", "import.undo", { id });
  expect(await all()).toEqual(before);
  await x.refused("tari", "import.undo", { id }, /already undone/);
});
it("does not undo an import whose stock has been used", async () => {
  const [im] = await x.db.insert(t.imports).values({ companyId: company, kind: "inventory", filename: "a.csv", sheet: "CSV", columns: ["Material", "Quantity", "Location"], rows: [["Rope", "10", "Onne yard"]], mapping: matchColumns("inventory", ["Material", "Quantity", "Location"]), matched: 3, createdBy: "Tari Briggs", createdAt: new Date(), fixes: { 2: { serial: "R-1" } } }).returning();
  const { rows } = await checkedImport(company, im);
  if (rows[0].state === "fix") await x.act("tari", "import.fix", { id: im.id, fixes: [{ row: 2, field: rows[0].problem!.field, value: rows[0].problem!.suggest || "R-1" }] });
  await x.act("tari", "import.apply", { id: im.id });
  await x.act("sola", "stock.issue", { id: (await x.stock("Rope", "Onne yard")).id, quantity: 1, to: "Crane crew" });
  await x.refused("tari", "import.undo", { id: im.id }, /used or counted/);
});
it.each(["inventory", "rentals", "contractors"] as ImportKind[])("reads its own %s template", async (kind) => {
  const names = FIELDS[kind].map((f) => f.label);
  const sheet = await readSheet("t.xlsx", new Uint8Array(await plainXlsx("Sheet", names, [names.map(() => "x")])));
  expect(matchColumns(kind, sheet.columns)).toEqual(FIELDS[kind].map((f) => f.key));
});
