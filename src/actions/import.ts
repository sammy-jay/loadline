import { action, find, id, nextCode, Refuse, z, type Actions, type Ctx } from "./engine";
import type { DB, New } from "@/db";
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
      await c.tx.imports.set({ id: im.id }, { mapping: i.mapping, dateOrder: i.dateOrder, onExisting: i.onExisting });
      if (i.remember) for (const [n, col] of im.columns.entries()) {
        await c.tx.importMatches.put({ companyId: c.companyId, kind: im.kind, column: columnKey(col) }, { field: i.mapping[n] });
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
      await c.tx.imports.set({ id: im.id }, { fixes });
    },
  }),
  "import.drop": action({
    need: "any", input: z.object({ id }),
    async run(c, i) {
      const im = await open(c, i.id);
      if (im.status !== "open") throw new Refuse("This import is already finished");
      await c.tx.imports.remove({ id: im.id });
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
        const s = await c.tx.sites.add({ companyId: c.companyId, name: name.slice(1), kind: "yard", port: name.slice(1) });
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
        const fresh: (New<"stock">)[] = [];
        for (const r of go) {
          const v = r.values, siteId = siteIds.get(String(v.location))!, place = String(v.location).replace(/^\+/, "");
          const low = Number(v.onHand) < Number(v.minimum ?? 0);
          if (r.existingId) {
            const old = await find(c, "stock", r.existingId, "The material");
            before.push({ id: old.id, values: { onHand: old.onHand, minimum: old.minimum, arrivedOn: old.arrivedOn, siteId: old.siteId } });
            await c.tx.stock.set({ id: old.id }, { onHand: Number(v.onHand), minimum: v.minimum === null ? old.minimum : Number(v.minimum), arrivedOn: str(v.arrivedOn) ?? old.arrivedOn, siteId, changedAt: c.at, changedBy: c.s.user.name, changeNote: `Imported from ${im.filename}` });
            if (old.onHand !== Number(v.onHand)) await c.tx.movements.add({ companyId: c.companyId, stockId: old.id, title: old.shortName, movement: "Changed by an import", note: `Set to ${num(Number(v.onHand))} by an import`, quantity: Number(v.onHand) - old.onHand, by: c.s.user.name, at: c.at });
            count(place, "updated", low);
          } else {
            const name = String(v.name);
            fresh.push({ companyId: c.companyId, code: code(fresh.length + 1), name, shortName: name.split(",")[0], unit: str(v.unit) ?? "off", serial: str(v.serial) ?? "", siteId, onHand: Number(v.onHand), minimum: Number(v.minimum ?? 0), arrivedOn: str(v.arrivedOn), importId: im.id });
            count(place, "added", low);
          }
        }
        added.push(...(await c.tx.stock.addAll(fresh)).map((x) => x.id));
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
            await c.tx.rentals.set({ id: r.existingId }, { ...data, waybill: data.waybill ?? waybill });
            count(con.name, "updated", false);
          } else {
            const row = await c.tx.rentals.add({ ...data, companyId: c.companyId, code: code(++n), importId: im.id });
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
            await c.tx.contractors.set({ id: r.existingId }, { name: data.name, service: data.service, contractValue: data.contractValue || contractValue, contactName: data.contactName ?? contactName, contactEmail: data.contactEmail ?? contactEmail });
            count("Contractors", "updated", false);
          } else {
            const row = await c.tx.contractors.add({ ...data, companyId: c.companyId, contactRole: data.contactName ? "Contact" : null, openingCertified: paid, openingPaid: paid, importId: im.id });
            if (certified > paid) await c.tx.invoices.add({ companyId: c.companyId, contractorId: row.id, number: null, period: "Opening balance", amount: certified - paid, dueOn: str(v.dueOn) ?? c.on });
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
      await c.tx.imports.set({ id: im.id }, { status: "done", finishedAt: c.at, result, fixes: { ...im.fixes, _done: { rows: all } } });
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
      const table = (im.kind === "inventory" ? c.tx.stock : im.kind === "rentals" ? c.tx.rentals : c.tx.contractors) as DB["stock"];
      const { companyId } = c, mine = { companyId, id: { $in: addedIds } };
      if (im.kind === "contractors" && (await c.tx.rentals.one({ companyId, contractorId: { $in: addedIds } }))) throw new Refuse("Some of these contractors already have rentals, so the import cannot be undone");
      // Undoing must never wipe out work done since, so anything used after the import stops it.
      if (im.kind === "inventory") {
        const moved = await c.tx.movements.one({ companyId, stockId: { $in: addedIds } }), old = await c.tx.stock.find({ companyId, id: { $in: before.map((b) => b.id) } });
        if (moved || old.some((x) => x.changeNote !== `Imported from ${im.filename}`)) throw new Refuse("Some of this stock has been used or counted since, so the import cannot be undone");
      }
      if (im.kind === "rentals" && (await c.tx.rentals.find(mine)).some((x) => x.returnedOn || x.offHireAskedAt)) throw new Refuse("Some of these rentals have been returned or asked off hire since, so the import cannot be undone");
      if (im.kind === "contractors") await c.tx.invoices.remove({ companyId, contractorId: { $in: addedIds } });
      await table.remove(mine);
      for (const b of before) await table.set({ companyId, id: b.id }, b.values);
      await c.tx.imports.set({ id: im.id }, { status: "undone" });
      await c.log({ title: "Import undone", sub: im.filename, short: "Import undone", before: `${num(im.result.added)} added, ${num(im.result.updated)} updated`, after: "As it was before", kind: "removed", area: im.kind === "inventory" ? "Inventory" : im.kind === "rentals" ? "Rentals" : "Contractors", entity: "import", entityId: im.id });
      return { home: KINDS[im.kind].home };
    },
  }),
};
