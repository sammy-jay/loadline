import { NextResponse } from "next/server";
import { Refuse } from "@/actions/refuse";
import { getDb } from "@/db";
import { allow } from "@/lib/limits";
import { turnOwnerStep } from "@/owner/second";
import { withOwner } from "@/owner/auth";

/** Turns an owner's second sign-in step on, or ends it so that another phone can take over. Apart from the other changes, because keys and codes are never kept. */
export const POST = (req: Request) => withOwner(req, async (o) => {
  const b = ((await req.json().catch(() => null)) ?? {}) as { do?: unknown; code?: unknown; password?: unknown };
  if (b.do !== "start" && b.do !== "confirm" && b.do !== "off") throw new Refuse("This does not exist", 404);
  await allow(await getDb(), `owner-second:${o.id}`, 20, 15);
  return NextResponse.json(await turnOwnerStep(o, b.do, String(b.code ?? "").slice(0, 20), String(b.password ?? "").slice(0, 200)), { headers: { "cache-control": "no-store" } });
}, true);
