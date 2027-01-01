import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { action, mustBePaid, perform, Refuse, z, type Actions } from "@/actions/engine";
import { dropKept, ending, keep, looksRight, MAX_BYTES, TYPES } from "@/lib/storage";
import { can } from "@/lib/roles";
import { getDb } from "@/db";
import { allow } from "@/lib/limits";

const meta = z.object({
  type: z.enum(["Waybill", "Photo", "Certificate", "Invoice", "Contract"]), entity: z.enum(["stock", "rental", "contractor", "backload", "ago", "invoice", "equipment", "ticket", "quote"]), entityId: z.number().int().positive(),
  expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(), visibility: z.enum(["everyone", "money"]).default("everyone"),
  /** Replaces a file already there, or fills in one we were waiting for. */
  replaces: z.number().int().positive().nullish(), waybill: z.string().max(60).nullish(),
});

export const POST = (req: Request) => withSession(req, async (s) => {
  if (s.user.role === "Viewer") throw new Refuse("Your role cannot upload files", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 1e6) throw new Refuse("Files can be up to 25 MB", 413);
  await mustBePaid(await getDb(), s.company.id);
  await allow(await getDb(), `upload:${s.user.id}`, 200, 60);
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new Refuse("Pick a file");
  const name = file.name.replace(/[\\/\u0000-\u001f]/g, " ").trim().slice(0, 160);
  if (!TYPES[ending(name)]) throw new Refuse("Upload a PDF, JPG, PNG or Excel file");
  if (file.size > MAX_BYTES) throw new Refuse("Files can be up to 25 MB", 413);
  if (!file.size) throw new Refuse(`${name} is empty`);
  const data = new Uint8Array(await file.arrayBuffer());
  if (!looksRight(name, data)) throw new Refuse(`${name} is not really a ${ending(name).toUpperCase()} file`);
  const info = meta.parse(JSON.parse(String(form.get("meta"))));

  const upload: Actions = {
    "file.add": action({
      need: "any", input: meta,
      async run(c, i) {
        const db = c.tx;
        let label = "", sub = "", contractorId: number | null = null;
        const con = async (id: number) => db.contractors.one({ id, companyId: c.companyId });
        if (i.entity === "stock") { const x = await db.stock.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub] = [x.shortName, s.sites.find((y) => y.id === x.siteId)?.name ?? ""]; }
        if (i.entity === "rental") { const x = await db.rentals.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub, contractorId] = [x.name, (await con(x.contractorId))?.name ?? "", x.contractorId]; }
        if (i.entity === "contractor") { const x = await con(i.entityId); if (x) [label, sub, contractorId] = [`Contract ${x.contractNo}`, x.name, x.id]; }
        if (i.entity === "invoice") { const x = await db.invoices.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub, contractorId] = [`${x.period} charges`, (await con(x.contractorId))?.name ?? "", x.contractorId]; }
        if (i.entity === "backload") { const x = await db.backloads.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub] = [`Backload ${x.number}`, x.vessel]; }
        if (i.entity === "ago") { const x = await db.tanks.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub] = ["AGO dip", x.name]; }
        if (i.entity === "equipment") { const x = await db.equipment.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub] = [x.name, x.code]; }
        if (i.entity === "ticket") { const x = await db.tickets.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub, contractorId] = [`Job ticket ${x.number}`, (await con(x.contractorId))?.name ?? "", x.contractorId]; }
        if (i.entity === "quote") { const x = await db.quotes.one({ id: i.entityId, companyId: c.companyId }); if (x) [label, sub, contractorId] = [`Quote ${x.number}`, (await con(x.contractorId))?.name ?? "", x.contractorId]; }
        if (!label) throw new Refuse("Pick the record this file belongs to");
        if ((i.entity === "invoice" || i.entity === "quote") && !can(s.user.role, "Service charges", "View")) throw new Refuse(`Your role cannot see ${i.entity}s`, 403);

        const row = { name, type: i.type, bytes: file.size, mime: TYPES[ending(name)], storageKey, missing: false, belongsLabel: label, belongsSub: sub, entity: i.entity, entityId: i.entityId, contractorId, addedBy: s.user.name, addedOn: c.on, expiresOn: i.expiresOn ?? null, visibility: i.visibility };
        let old = i.replaces ? await db.files.one({ id: i.replaces, companyId: c.companyId }) : null;
        if (!i.replaces && i.type === "Certificate" && contractorId) old = await db.files.one({ companyId: c.companyId, contractorId, missing: true }, { id: 1 });
        const saved = old
          ? (await db.files.take({ id: old.id }, { ...row, ...(i.replaces && !old.missing ? { type: old.type, belongsLabel: old.belongsLabel, belongsSub: old.belongsSub, entity: old.entity, entityId: old.entityId, contractorId: old.contractorId, visibility: old.visibility, expiresOn: i.expiresOn ?? old.expiresOn } : {}), versions: old.missing ? 1 : old.versions + 1, removedAt: null }))!
          : await db.files.add({ ...row, companyId: c.companyId, details: i.waybill ? { waybill: i.waybill } : {} });
        await c.log({ title: `${name} ${old && !old.missing ? "replaced" : "added"}`, sub: `Files, ${saved.belongsLabel}`, short: `${i.type} added`, before: old && !old.missing ? old.name : null, after: name, kind: old && !old.missing ? "changed" : "added", area: "Files", entity: "file", entityId: saved.id });
        return { id: saved.id, key: storageKey };
      },
    }),
  };
  // The file goes in first. If the change is then refused, or was already made before, this copy goes again.
  const storageKey = await keep(s.company.id, data);
  try {
    const out = await perform(upload, s, "file.add", info, { clientId: String(form.get("clientId") ?? "") || undefined, madeAt: String(form.get("madeAt") ?? "") || undefined });
    const { id, key } = out.result as { id: number; key: string };
    if (key !== storageKey) await dropKept(storageKey);
    return NextResponse.json({ ...out, result: { id } });
  } catch (e) { await dropKept(storageKey).catch(() => {}); throw e; }
});
