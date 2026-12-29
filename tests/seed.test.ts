import { beforeAll, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { getDb, type DB } from "@/db";
let db: DB;
beforeAll(async () => { process.env.DATA_DIR = "memory://"; process.env.DEMO_DATA = "1"; process.env.DATABASE_URL = ""; db = await getDb(); });
it("loads the sample company", async () => {
  const r = await db.execute(sql`select (select count(*) from rentals)::int as r, (select sum(kg) from backload_lines l join backloads b on b.id=l.backload_id where b.number='BL-0418')::int as kg, (select sum(kg) from backload_lines l join backloads b on b.id=l.backload_id where b.number='BL-0417')::int as kg17, (select sum(kg) from backload_lines l join backloads b on b.id=l.backload_id where b.number='BL-0416')::int as kg16, (select sum(kg) from backload_lines l join backloads b on b.id=l.backload_id where b.number='BL-0415')::int as kg15`);
  expect((r as unknown as { rows: object[] }).rows[0]).toEqual({ r: 9, kg: 41600, kg17: 18200, kg16: 26900, kg15: 22400 });
});
