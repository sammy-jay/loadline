import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { pack } from "@/lib/pack";
import { can } from "@/lib/roles";
import { only, readView, views, type ViewName } from "@/data/views";

/** A page's records on their own, for keeping an open page up to date. */
export const GET = (req: Request, { params }: { params: Promise<{ name: string }> }) => withSession(req, async (s) => {
  const { name } = await params;
  if (!Object.hasOwn(views, name)) return NextResponse.json({ error: "There is nothing here" }, { status: 404 });
  const { need } = views[name as ViewName];
  if (need && !can(s.user.role, need, "View")) return NextResponse.json({ error: "Your role cannot open this", area: need }, { status: 403 });
  const seen = await readView(s, name as ViewName, only(name as ViewName, Object.fromEntries(new URL(req.url).searchParams)));
  if (!seen) return NextResponse.json({ error: "This was not found. It may have been removed." }, { status: 404 });
  return new Response(pack(seen), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
});
