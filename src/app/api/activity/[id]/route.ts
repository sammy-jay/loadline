import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { canSeeActivity } from "@/data/activity";

export const GET = (req: Request, { params }: { params: Promise<{ id: string }> }) => withSession(req, async (s) => {
  const db = await getDb();
  const id = Number((await params).id);
  const row = Number.isInteger(id) ? await db.activity.one({ id, companyId: s.company.id }) : null;
  if (!row || !canSeeActivity(s.user.role, row)) return NextResponse.json({ error: "This entry was not found" }, { status: 404 });
  const same = { companyId: s.company.id, entity: row.entity ?? "settings", ...(row.entityId === null ? {} : { entityId: row.entityId }) } as const;
  const [log, own] = await Promise.all([
    row.entity ? db.activity.find(same, { sort: { at: 1, id: 1 } }) : [],
    row.entity && row.entityId ? db.history.find({ companyId: s.company.id, entity: row.entity, entityId: row.entityId }, { sort: { at: 1, id: 1 } }) : [],
  ]);
  // Rentals and contractors keep their own history. Other records use the log itself.
  const history = own.length ? own.map((h) => ({ at: h.at, who: h.who, text: h.text })) : log.map((h) => ({ at: h.at, who: h.who, text: h.title }));
  const { detail, ...rest } = row;
  return NextResponse.json({ ...rest, detail: { ...detail, undo: undefined }, undo: detail.undo?.label ?? null, history });
});
