import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { withSession } from "@/lib/http";
import { getDb, schema as t } from "@/db";
import { canSeeActivity } from "@/data/activity";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  const db = await getDb();
  const id = Number((await params).id);
  const [row] = Number.isInteger(id) ? await db.select().from(t.activity).where(and(eq(t.activity.id, id), eq(t.activity.companyId, s.company.id))) : [];
  if (!row || !canSeeActivity(s.user.role, row)) return NextResponse.json({ error: "This entry was not found" }, { status: 404 });
  const same = and(eq(t.activity.companyId, s.company.id), eq(t.activity.entity, row.entity ?? "settings"), row.entityId === null ? undefined : eq(t.activity.entityId, row.entityId));
  const [log, own] = await Promise.all([
    row.entity ? db.select().from(t.activity).where(same).orderBy(asc(t.activity.at), asc(t.activity.id)) : [],
    row.entity && row.entityId ? db.select().from(t.history).where(and(eq(t.history.companyId, s.company.id), eq(t.history.entity, row.entity), eq(t.history.entityId, row.entityId))).orderBy(asc(t.history.at), asc(t.history.id)) : [],
  ]);
  // Rentals and contractors keep their own history. Other records use the log itself.
  const history = own.length ? own.map((h) => ({ at: h.at, who: h.who, text: h.text })) : log.map((h) => ({ at: h.at, who: h.who, text: h.title }));
  const { detail, ...rest } = row;
  return NextResponse.json({ ...rest, detail: { ...detail, undo: undefined }, undo: detail.undo?.label ?? null, history });
});
