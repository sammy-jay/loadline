import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { withSession } from "@/lib/http";
import { schema as t } from "@/db";
import { action, perform, Refuse, z, type Actions } from "@/actions/engine";
import { ending, keep, looksRight, MAX_BYTES, TYPES } from "@/lib/storage";
import { can } from "@/lib/roles";

const meta = z.object({
  type: z.enum(["Waybill", "Photo", "Certificate", "Invoice"]), entity: z.enum(["stock", "rental", "contractor", "backload", "ago", "invoice"]), entityId: z.number().int().positive(),
  expiresOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish(), visibility: z.enum(["everyone", "money"]).default("everyone"),
  /** Replaces a file already there, or fills in one we were waiting for. */
  replaces: z.number().int().positive().nullish(), waybill: z.string().max(60).nullish(),
});

export const POST = (req: Request) => withSession(req, async (s) => {
  if (s.user.role === "Viewer") throw new Refuse("Your role cannot upload files", 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 1e6) throw new Refuse("Files can be up to 25 MB", 413);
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
        const con = async (id: number) => (await db.select().from(t.contractors).where(and(eq(t.contractors.id, id), eq(t.contractors.companyId, c.companyId))))[0];
        if (i.entity === "stock") { const [x] = await db.select().from(t.stock).where(and(eq(t.stock.id, i.entityId), eq(t.stock.companyId, c.companyId))); if (x) [label, sub] = [x.shortName, s.sites.find((y) => y.id === x.siteId)?.name ?? ""]; }
        if (i.entity === "rental") { const [x] = await db.select().from(t.rentals).where(and(eq(t.rentals.id, i.entityId), eq(t.rentals.companyId, c.companyId))); if (x) [label, sub, contractorId] = [x.name, (await con(x.contractorId))?.name ?? "", x.contractorId]; }
        if (i.entity === "contractor") { const x = await con(i.entityId); if (x) [label, sub, contractorId] = [`Contract ${x.contractNo}`, x.name, x.id]; }
        if (i.entity === "invoice") { const [x] = await db.select().from(t.invoices).where(and(eq(t.invoices.id, i.entityId), eq(t.invoices.companyId, c.companyId))); if (x) [label, sub, contractorId] = [`${x.period} charges`, (await con(x.contractorId))?.name ?? "", x.contractorId]; }
        if (i.entity === "backload") { const [x] = await db.select().from(t.backloads).where(and(eq(t.backloads.id, i.entityId), eq(t.backloads.companyId, c.companyId))); if (x) [label, sub] = [`Backload ${x.number}`, x.vessel]; }
        if (i.entity === "ago") { const [x] = await db.select().from(t.tanks).where(and(eq(t.tanks.id, i.entityId), eq(t.tanks.companyId, c.companyId))); if (x) [label, sub] = ["AGO dip", x.name]; }
        if (!label) throw new Refuse("Pick the record this file belongs to");
        if (i.entity === "invoice" && !can(s.user.role, "Service charges", "View")) throw new Refuse("Your role cannot see invoices", 403);

        const storageKey = await keep(c.companyId, data);
        const row = { name, type: i.type, bytes: file.size, mime: TYPES[ending(name)], storageKey, missing: false, belongsLabel: label, belongsSub: sub, entity: i.entity, entityId: i.entityId, contractorId, addedBy: s.user.name, addedOn: c.on, expiresOn: i.expiresOn ?? null, visibility: i.visibility };
        let old = i.replaces ? (await db.select().from(t.files).where(and(eq(t.files.id, i.replaces), eq(t.files.companyId, c.companyId))))[0] : undefined;
        if (!i.replaces && i.type === "Certificate" && contractorId) old = (await db.select().from(t.files).where(and(eq(t.files.companyId, c.companyId), eq(t.files.contractorId, contractorId), eq(t.files.missing, true))))[0];
        const [saved] = old
          ? await db.update(t.files).set({ ...row, ...(i.replaces && !old.missing ? { type: old.type, belongsLabel: old.belongsLabel, belongsSub: old.belongsSub, entity: old.entity, entityId: old.entityId, contractorId: old.contractorId, visibility: old.visibility, expiresOn: i.expiresOn ?? old.expiresOn } : {}), versions: old.missing ? 1 : old.versions + 1, removedAt: null }).where(eq(t.files.id, old.id)).returning()
          : await db.insert(t.files).values({ ...row, companyId: c.companyId, details: i.waybill ? { waybill: i.waybill } : {} }).returning();
        await c.log({ title: `${name} ${old && !old.missing ? "replaced" : "added"}`, sub: `Files, ${saved.belongsLabel}`, short: `${i.type} added`, before: old && !old.missing ? old.name : null, after: name, kind: old && !old.missing ? "changed" : "added", area: "Files", entity: "file", entityId: saved.id });
        return { id: saved.id };
      },
    }),
  };
  const out = await perform(upload, s, "file.add", info, { clientId: String(form.get("clientId") ?? "") || undefined, madeAt: String(form.get("madeAt") ?? "") || undefined });
  return NextResponse.json(out);
});
