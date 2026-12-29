import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { and, eq, gt } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import { canSeeFile } from "@/data/search";
import { getContractors, getFiles, getStock } from "@/data/tables";
import { fileHref } from "@/data/links";
import { paperOf } from "@/data/paper";
import { firstWord, num } from "@/lib/format";
import { FileView } from "./view";

type P = { params: Promise<{ id: string }> };
const load = async (p: P["params"]) => { const s = await requireSession(); const { id } = await p; return { s, f: (await getFiles(s.company.id)).find((x) => String(x.id) === id && canSeeFile(s.user.role, x)) }; };
export async function generateMetadata({ params }: P): Promise<Metadata> { return { title: (await load(params)).f?.name ?? "File" }; }
export default async function Page({ params }: P) {
  const { s, f } = await load(params);
  if (!f) notFound();
  const db = await getDb(), d = f.details;
  // A waybill that says more than was counted in.
  let gap: { title: string; text: string } | null = null;
  if (f.entity === "stock" && f.entityId && d.waybill && d.sent) {
    const got = await db.select().from(t.movements).where(and(eq(t.movements.companyId, s.company.id), eq(t.movements.stockId, f.entityId), eq(t.movements.reference, d.waybill), gt(t.movements.quantity, 0)));
    const counted = got.reduce((n, m) => n + m.quantity, 0), unit = (await getStock(s.company.id)).find((x) => x.id === f.entityId)?.unit ?? d.unit ?? "";
    const what = f.belongsLabel.split(" ").pop()!.toLowerCase(), u = unit === "off" ? "" : ` ${unit}`;
    if (got.length && counted < d.sent) gap = { title: `${num(d.sent - counted)}${u} of ${what} is missing`, text: `The waybill says ${num(d.sent)}${u}. ${got[0].by} counted ${num(counted)}${u}.` };
  }
  const con = (await getContractors(s.company.id)).find((c) => c.id === f.contractorId);
  return <FileView key={`${f.id}:${f.versions}:${f.missing}`} gap={gap} paper={await paperOf(s, f)}
    f={{ id: f.id, name: f.name, type: f.type, bytes: f.bytes, mime: f.mime, kept: !!f.storageKey, missing: f.missing, addedBy: f.addedBy, addedOn: f.addedOn, expiresOn: f.expiresOn, visibility: f.visibility, versions: f.versions, asked: !!f.askedAt, label: f.belongsLabel, sub: f.belongsSub, entity: f.entity, entityId: f.entityId, href: fileHref(f), details: { waybill: d.waybill ?? "", supplier: d.supplier ?? (f.type === "Photo" ? "" : con?.name ?? ""), sent: d.sent ?? null, sentLabel: d.sentLabel ?? null } }} contact={con?.contactEmail ? firstWord(con.contactName ?? con.name) : null} />;
}
