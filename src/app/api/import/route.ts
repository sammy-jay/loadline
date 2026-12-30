import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import type { ImportKind } from "@/db/schema";
import { mustBePaid, Refuse } from "@/actions/engine";
import { canImport } from "@/actions/import";
import { FIELDS, KINDS, matchColumns } from "@/lib/import";
import { readSheet, Unreadable } from "@/lib/read-sheet";
import { ending, looksRight } from "@/lib/storage";
import { now } from "@/lib/clock";

const MOST = 10 * 1024 * 1024;
export const POST = (req: Request) => withSession(req, async (s) => {
  if (Number(req.headers.get("content-length") ?? 0) > MOST + 1e5) throw new Refuse("Import files can be up to 10 MB", 413);
  await mustBePaid(await getDb(), s.company.id);
  const form = await req.formData(), file = form.get("file"), kind = String(form.get("kind")) as ImportKind;
  if (!Object.hasOwn(KINDS, kind)) throw new Refuse("Pick what is in the file");
  if (!canImport(s.user.role, kind)) throw new Refuse(`Your role cannot import ${KINDS[kind].many}`, 403);
  if (!(file instanceof File) || !file.size) throw new Refuse("Pick a file that is not empty");
  const name = file.name.replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 160);
  if (!["xlsx", "xls", "csv"].includes(ending(name))) throw new Refuse("Pick an Excel or CSV file");
  if (file.size > MOST) throw new Refuse("Import files can be up to 10 MB", 413);
  const data = new Uint8Array(await file.arrayBuffer());
  if (!looksRight(name, data)) throw new Refuse(`${name} is not really an Excel file`);
  let read;
  try { read = await readSheet(name, data, String(form.get("sheet") ?? "") || undefined); } catch (e) { if (e instanceof Unreadable) throw new Refuse(e.message); throw e; }

  const db = await getDb();
  const known = await db.importMatches.find({ companyId: s.company.id, kind });
  const keys = new Set(["", ...FIELDS[kind].map((f) => f.key)]);
  const mapping = matchColumns(kind, read.columns, Object.fromEntries(known.filter((k) => keys.has(k.field)).map((k) => [k.column, k.field])));
  // Picking another sheet of the same file replaces the first try.
  const before = Number(form.get("instead")) || 0;
  if (before) await db.imports.remove({ id: before, companyId: s.company.id, status: "open" });
  // One record can hold 16 MB, so a sheet with very long texts has to be split.
  if (Buffer.byteLength(JSON.stringify(read.rows)) > 12 * 1024 * 1024) throw new Refuse("This sheet holds too much text for one import. Split it into two files.", 413);
  const row = await db.imports.add({ companyId: s.company.id, kind, filename: name, sheet: read.sheet, columns: read.columns, rows: read.rows, mapping, matched: mapping.filter(Boolean).length, createdBy: s.user.name, createdAt: now() });
  return NextResponse.json({ id: row.id, sheets: read.sheets });
});
