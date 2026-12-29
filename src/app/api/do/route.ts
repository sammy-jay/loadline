import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { run } from "@/actions";

export const POST = (req: Request) => withSession(req, async (s) => {
  const body = (await req.json().catch(() => null)) as { action?: unknown; payload?: unknown; clientId?: unknown; madeAt?: unknown } | null;
  if (!body || typeof body.action !== "string") return NextResponse.json({ error: "This request is not complete" }, { status: 400 });
  const out = await run(s, body.action, body.payload, {
    clientId: typeof body.clientId === "string" ? body.clientId.slice(0, 80) : undefined,
    madeAt: typeof body.madeAt === "string" ? body.madeAt : undefined,
  });
  return NextResponse.json(out);
});
