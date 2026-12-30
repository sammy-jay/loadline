import { after, NextResponse } from "next/server";
import { getDb } from "@/db";
import { deliver } from "@/lib/mail";
import { runOwner } from "@/owner/actions";
import { withOwner } from "@/owner/auth";

export const POST = (req: Request) => withOwner(req, async (o) => {
  const body = (await req.json().catch(() => null)) as { action?: unknown; payload?: unknown } | null;
  if (!body || typeof body.action !== "string") return NextResponse.json({ error: "This request is not complete" }, { status: 400 });
  const out = await runOwner(o, body.action, body.payload);
  if (out.mail === "waiting") after(async () => void (await deliver(await getDb())));
  return NextResponse.json(out);
});
