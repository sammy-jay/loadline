import { NextResponse } from "next/server";
import { pack } from "@/lib/pack";
import { withOwner } from "@/owner/auth";
import { readOwnerView, views, type ViewName } from "@/owner/views";

export const GET = (req: Request, { params }: { params: Promise<{ name: string }> }) => withOwner(req, async (o) => {
  const { name } = await params;
  if (!Object.hasOwn(views, name)) return NextResponse.json({ error: "There is nothing here" }, { status: 404 });
  const seen = await readOwnerView(o, name as ViewName, Object.fromEntries(new URL(req.url).searchParams));
  if (!seen) return NextResponse.json({ error: "This is not here any more" }, { status: 404 });
  return new Response(pack(seen), { headers: { "content-type": "application/json", "cache-control": "no-store" } });
});
