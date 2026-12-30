import { after, NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { run } from "@/actions";
import { getDb } from "@/db";
import { deliver } from "@/lib/mail";

type Body = { action?: unknown; payload?: unknown; clientId?: unknown; madeAt?: unknown; was?: unknown; take?: unknown };
export const POST = (req: Request) => withSession(req, async (s) => {
  const body = (await req.json().catch(() => null)) as Body | null;
  if (!body || typeof body.action !== "string") return NextResponse.json({ error: "This request is not complete" }, { status: 400 });
  const out = await run(s, body.action, body.payload, {
    clientId: typeof body.clientId === "string" ? body.clientId.slice(0, 80) : undefined,
    madeAt: typeof body.madeAt === "string" ? body.madeAt : undefined,
    was: body.was && typeof body.was === "object" ? (body.was as Record<string, unknown>) : undefined,
    take: Array.isArray(body.take) ? body.take.filter((x) => typeof x === "string") : undefined,
  });
  if (out.mail === "waiting") after(async () => void (await deliver(await getDb())));
  return NextResponse.json(out);
});
