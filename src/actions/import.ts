import { and, eq, inArray } from "drizzle-orm";
import { action, find, id, nextCode, Refuse, t, z, type Actions, type Ctx } from "./engine";
import { importWorld } from "@/data/imports";
import { checkRows, columnKey, FIELDS, KINDS, NEW_PLACE } from "@/lib/import";
import { can } from "@/lib/roles";
import { firstWord, num } from "@/lib/format";
import type { Currency, ImportKind, ImportResult } from "@/db/schema";

const SECTION = { inventory: "Inventory", rentals: "Rentals", contractors: "Service charges" } as const;
export const canImport = (role: Ctx["s"]["user"]["role"], kind: ImportKind) => can(role, SECTION[kind], "Edit");
async function open(c: Ctx, importId: number) {
  const im = await find(c, "imports", importId, "This import");
  if (!canImport(c.s.user.role, im.kind)) throw new Refuse(`Your role cannot import ${KINDS[im.kind].many}`, 403);
  return im;
}

export const importActions: Actions = {
  "import.match": action({
    need: "any",
    input: z.object({ id, mapping: z.array(z.string()), dateOrder: z.enum(["dmy", "mdy", "ymd"]), onExisting: z.enum(["update", "skip", "ask"]), remember: z.boolean() }),
    async run(c, i) {
      const im = await open(c, i.id);
      if (im.status !== "open") throw new Refuse("This import is already finished");
      const keys = FIELDS[im.kind].map((f) => f.key);
      if (i.mapping.length !== im.columns.length || i.mapping.some((m) => m && !keys.includes(m))) throw new Refuse("The columns do not match the file");
      const twice = i.mapping.find((m, n) => m && i.mapping.indexOf(m) !== n);
      if (twice) throw new Refuse(`Two columns go into ${FIELDS[im.kind].find((f) => f.key === twice)!.label}. Pick one.`);
      const lost = FIELDS[im.kind].find((f) => f.required && !i.mapping.includes(f.key));
      if (lost) throw new Refuse(`Pick the column that holds the ${lost.label.toLowerCase()}`);
      await c.tx.update(t.imports).set({ mapping: i.mapping, dateOrder: i.dateOrder, onExisting: i.onExisting }).where(eq(t.imports.id, im.id));
      if (i.remember) for (const [n, col] of im.columns.entries()) {
        const row = { companyId: c.companyId, kind: im.kind, column: columnKey(col), field: i.mapping[n] };
        await c.tx.insert(t.importMatches).values(row).onConflictDoUpdate({ target: [t.importMatches.companyId, t.importMatches.kind, t.importMatches.column], set: { field: row.field } });
      }
    },
  }),
  "import.fix": action({
    need: "any",
    input: z.object({ id, fixes: z.array(z.object({ row: z.number().int().min(2), field: z.string().max(40), value: z.string().max(300) })).min(1).max(5000) }),
    async run(c, i) {
      const im = await open(c, i.id);
      if (im.status !== "open" && !im.result?.left) throw new Refuse("This import is already finished");
      const fixes = structuredClone(im.fixes);
      for (const f of i.fixes) (fixes[f.row] ??= {})[f.field] = f.value;
      await c.tx.update(t.imports).set({ fixes }).where(eq(t.imports.id, im.id));
    },
  }),
  "import.drop": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      const im = await open(c, i.id);
      if (im.status !== "open") throw new Refuse("This import is already finished");
      await c.tx.delete(t.imports).where(eq(t.imports.id, im.id));
    },
  }),
  "import.apply": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      const im = await open(c, i.id);
      if (im.status === "undone") throw new Refuse("This import was undone. Upload the file again.");
      const world = await importWorld(c.tx, c.companyId, im);
      let rows = checkRows(im.kind, im.rows, im.mapping, im.fixes, world);
      const done = new Set<number>((im.fixes._done?.rows ?? "").split(",").filter(Boolean).map(Number));
      rows = rows.filter((r) => !done.has(r.row));
      const skip = (r: (typeof rows)[number]) => r.state === "exists" && (im.onExisting === "skip" || (im.onExisting === "ask" && im.fixes[r.row]?._existing !== "update"));
      const go = rows.filter((r) => r.state !== "fix" && !skip(r));
      if (!go.length) throw new Refuse("No rows are ready yet");

      const siteIds = new Map(world.sites.map((s) => [s.name, s.id]));
      for (const name of new Set(go.map((r) => String(r.values.location ?? "")).filter((v) => v.startsWith(NEW_PLACE)))) {
        if (!can(c.s.user.role, "People and roles", "Full")) throw new Refuse("Only a super admin can add a new location", 403);
        const [s] = await c.tx.insert(t.sites).values({ companyId: c.companyId, name: name.slice(1), kind: "yard", port: name.slice(1) }).returning();
        siteIds.set(name, s.id);
      }
      const added: number[] = [], before: ImportResult["before"] = [];
      const places = new Map<string, { name: string; added: number; updated: number; low: number }>();
      const count = (name: string, key: "added" | "updated", low: boolean) => {
        const p = places.get(name) ?? { name, added: 0, updated: 0, low: 0 };
        p[key]++; if (low) p.low++;
        places.set(name, p);
      };
      const str = (v: unknown) => (v === null || v === undefined ? null : String(v));

      if (im.kind === "inventory") {
        const code = await nextCode(c, "stock", "MAT", 101, 4);
        const fresh: (typeof t.stock.$inferInsert)[] = [];
        for (const r of go) {
          const v = r.values, siteId = siteIds.get(String(v.location))!, place = String(v.location).replace(/^\+/, "");
          const low = Number(v.onHand) < Number(v.minimum ?? 0);
          if (r.existingId) {
            const old = await find(c, "stock", r.existingId, "The material");
            before.push({ id: old.id, values: { onHand: old.onHand, minimum: old.minimum, arrivedOn: old.arrivedOn, siteId: old.siteId } });
            await c.tx.update(t.stock).set({ onHand: Number(v.onHand), minimum: v.minimum === null ? old.minimum : Number(v.minimum), arrivedOn: str(v.arrivedOn) ?? old.arrivedOn, siteId, changedAt: c.at, changedBy: c.s.user.name, changeNote: `Imported from ${im.filename}` }).where(eq(t.stock.id, old.id));
            if (old.onHand !== Number(v.onHand)) await c.tx.insert(t.movements).values({ companyId: c.companyId, stockId: old.id, title: old.shortName, movement: "Changed by an import", note: `Set to ${num(Number(v.onHand))} by an import`, quantity: Number(v.onHand) - old.onHand, by: c.s.user.name, at: c.at });
            count(place, "updated", low);
          } else {
            const name = String(v.name);
            fresh.push({ companyId: c.companyId, code: code(fresh.length + 1), name, shortName: name.split(",")[0], unit: str(v.unit) ?? "off", serial: str(v.serial) ?? "", siteId, onHand: Number(v.onHand), minimum: Number(v.minimum ?? 0), arrivedOn: str(v.arrivedOn), importId: im.id });
            count(place, "added", low);
          }
        }
        for (let n = 0; n < fresh.length; n += 500) added.push(...(await c.tx.insert(t.stock).values(fresh.slice(n, n + 500)).returning({ id: t.stock.id })).map((x) => x.id));
      } else if (im.kind === "rentals") {
        const code = await nextCode(c, "rentals", "RN", 1001, 4);
        const home = c.s.sites.find((s) => s.kind === "field")?.id ?? c.s.sites[0]?.id;
        let n = 0;
        for (const r of go) {
          const v = r.values, con = world.contractors.find((x) => x.name === v.contractor)!;
          const data = { name: String(v.name), shortName: String(v.name).split(",")[0], contractorId: con.id, siteId: v.location ? siteIds.get(String(v.location))! : home, serial: String(v.serial), waybill: str(v.waybill), startOn: String(v.startOn), endOn: String(v.endOn), currency: v.currency as Currency, dayRate: Math.round(Number(v.dayRate) * 100) };
          if (r.existingId) {
            const { name, contractorId, waybill, startOn, endOn, currency, dayRate } = await find(c, "rentals", r.existingId, "The rental");
            before.push({ id: r.existingId, values: { name, contractorId, waybill, startOn, endOn, currency, dayRate } });
            await c.tx.update(t.rentals).set({ ...data, waybill: data.waybill ?? waybill }).where(eq(t.rentals.id, r.existingId));
            count(con.name, "updated", false);
          } else {
            const [row] = await c.tx.insert(t.rentals).values({ ...data, companyId: c.companyId, code: code(++n), importId: im.id }).returning();
            await c.hist("rental", row.id, `Imported from ${im.filename}`);
            added.push(row.id);
            count(con.name, "added", false);
          }
        }
      } else {
        for (const r of go) {
          const v = r.values, paid = Math.round(Number(v.paid ?? 0) * 100), certified = Math.max(paid, Math.round(Number(v.certified ?? 0) * 100));
          const data = { name: String(v.name), shortName: firstWord(String(v.name)), service: String(v.service), contractNo: String(v.contractNo), currency: v.currency as Currency, contractValue: Math.round(Number(v.contractValue ?? 0) * 100), contactName: str(v.contactName), contactEmail: str(v.contactEmail) };
          if (r.existingId) {
            const { name, service, contractValue, contactName, contactEmail } = await find(c, "contractors", r.existingId, "The contractor");
            before.push({ id: r.existingId, values: { name, service, contractValue, contactName, contactEmail } });
            // Balances of contractors already in Loadline come from their invoices, so they stay as they are.
            await c.tx.update(t.contractors).set({ name: data.name, service: data.service, contractValue: data.contractValue || contractValue, contactName: data.contactName ?? contactName, contactEmail: data.contactEmail ?? contactEmail }).where(eq(t.contractors.id, r.existingId));
            count("Contractors", "updated", false);
          } else {
            const [row] = await c.tx.insert(t.contractors).values({ ...data, companyId: c.companyId, contactRole: data.contactName ? "Contact" : null, openingCertified: paid, openingPaid: paid, importId: im.id }).returning();
            if (certified > paid) await c.tx.insert(t.invoices).values({ companyId: c.companyId, contractorId: row.id, number: null, period: "Opening balance", amount: certified - paid, dueOn: str(v.dueOn) ?? c.on });
            added.push(row.id);
            count("Contractors", "added", false);
          }
        }
      }

      const old = im.result;
      for (const p of old?.places ?? []) { const q = places.get(p.name); places.set(p.name, q ? { name: p.name, added: p.added + q.added, updated: p.updated + q.updated, low: p.low + q.low } : p); }
      const rank = new Map(c.s.sites.map((s, n) => [s.name, n]));
      const list = [...places.values()].sort((a, b) => (rank.get(a.name) ?? 99) - (rank.get(b.name) ?? 99));
      const result: ImportResult = {
        added: added.length + (old?.added ?? 0), updated: before.length + (old?.updated ?? 0), left: rows.filter((r) => r.state === "fix").length, places: list,
        addedIds: [...(old?.addedIds ?? []), ...added], before: [...(old?.before ?? []), ...before],
      };
      const all = [...done, ...go.map((r) => r.row)].join(",");
      await c.tx.update(t.imports).set({ status: "done", finishedAt: c.at, result, fixes: { ...im.fixes, _done: { rows: all } } }).where(eq(t.imports.id, im.id));
      await c.log({
        title: `${num(go.length)} ${go.length === 1 ? KINDS[im.kind].one : KINDS[im.kind].many} imported`, sub: im.filename, short: `${num(go.length)} ${KINDS[im.kind].many} imported`, before: null, after: `${num(added.length)} added, ${num(before.length)} updated`,
        kind: "added", area: im.kind === "inventory" ? "Inventory" : im.kind === "rentals" ? "Rentals" : "Contractors", entity: "import", entityId: im.id, detail: { undo: { action: "import.undo", payload: { id: im.id }, label: "Undo this import" } },
      });
      return { id: im.id, added: added.length, updated: before.length, left: result.left };
    },
  }),
  "import.undo": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      const im = await open(c, i.id);
      if (im.status !== "done" || !im.result) throw new Refuse("This import was already undone");
      const { addedIds, before } = im.result;
      const table = im.kind === "inventory" ? t.stock : im.kind === "rentals" ? t.rentals : t.contractors;
      const where = and(eq(table.companyId, c.companyId), inArray(table.id, addedIds.length ? addedIds : [0]));
      if (im.kind === "contractors" && addedIds.length) {
        const used = await c.tx.select({ id: t.rentals.id }).from(t.rentals).where(inArray(t.rentals.contractorId, addedIds));
        if (used.length) throw new Refuse("Some of these contractors already have rentals, so the import cannot be undone");
      }
      // Undoing must never wipe out work done since, so anything used after the import stops it.
      if (im.kind === "inventory") {
        const moved = addedIds.length ? await c.tx.select({ id: t.movements.id }).from(t.movements).where(inArray(t.movements.stockId, addedIds)).limit(1) : [];
        const old = before.length ? await c.tx.select({ note: t.stock.changeNote }).from(t.stock).where(inArray(t.stock.id, before.map((b) => b.id))) : [];
        if (moved.length || old.some((x) => x.note !== `Imported from ${im.filename}`)) throw new Refuse("Some of this stock has been used or counted since, so the import cannot be undone");
      }
      if (im.kind === "rentals" && addedIds.length) {
        const used = await c.tx.select({ returnedOn: t.rentals.returnedOn, asked: t.rentals.offHireAskedAt }).from(t.rentals).where(where);
        if (used.some((x) => x.returnedOn || x.asked)) throw new Refuse("Some of these rentals have been returned or asked off hire since, so the import cannot be undone");
      }
      if (addedIds.length) await c.tx.delete(table).where(where);
      for (const b of before) await c.tx.update(table).set(b.values as never).where(and(eq(table.companyId, c.companyId), eq(table.id, b.id)));
      await c.tx.update(t.imports).set({ status: "undone" }).where(eq(t.imports.id, im.id));
      await c.log({ title: "Import undone", sub: im.filename, short: "Import undone", before: `${num(im.result.added)} added, ${num(im.result.updated)} updated`, after: "As it was before", kind: "removed", area: im.kind === "inventory" ? "Inventory" : im.kind === "rentals" ? "Rentals" : "Contractors", entity: "import", entityId: im.id });
      return { home: KINDS[im.kind].home };
    },
  }),
};
