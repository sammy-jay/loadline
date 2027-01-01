import { APP_NAME } from "@/lib/app";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { Refuse } from "@/actions/engine";
import { getDb } from "@/db";
import { now } from "@/lib/clock";
import { newToken, tokenId } from "@/lib/passwords";

/** Sent only to /owner, so no page of a company ever sees it. */
const COOKIE = "loadline-owner", PATH = "/owner", DAY = 86400000;
export type Owner = { id: number; name: string; email: string; session: string; /** Has to turn on the second sign-in step before anything else. */ setUpSecond?: boolean };

export async function startOwner(ownerId: number, keep: boolean) {
  const db = await getDb(), token = newToken(), expiresAt = new Date(Date.now() + (keep ? 14 : 1) * DAY);
  await db.ownerSessions.add({ id: tokenId(token), ownerId, expiresAt });
  await db.owners.set({ id: ownerId }, { lastActiveAt: now() });
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", path: PATH, secure: process.env.APP_URL?.startsWith("https") ?? false, ...(keep ? { expires: expiresAt } : {}) });
}
export async function endOwner() {
  const jar = await cookies(), token = jar.get(COOKIE)?.value;
  if (token) await (await getDb()).ownerSessions.remove({ id: tokenId(token) });
  jar.delete({ name: COOKIE, path: PATH });
}
export async function readOwner(session: string): Promise<Owner | null> {
  const db = await getDb(), held = await db.ownerSessions.one({ id: session, expiresAt: { $gt: new Date() } }), o = held && (await db.owners.one({ id: held.ownerId }));
  return o ? { id: o.id, name: o.name, email: o.email, session, ...(o.second?.on ? {} : { setUpSecond: true }) } : null;
}
export const getOwner = cache(async () => { const token = (await cookies()).get(COOKIE)?.value; return token ? readOwner(tokenId(token)) : null; });
export async function requireOwner() { const o = await getOwner(); if (!o) redirect("/owner/sign-in"); if (o.setUpSecond) redirect("/owner/second-step"); return o; }

/** Runs an API handler for an owner. Changes must come from our own pages. `early`: also before the second step is on. */
export async function withOwner(req: Request, run: (o: Owner) => Promise<Response>, early = false): Promise<Response> {
  try {
    if (req.method !== "GET") {
      const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: `This request did not come from ${APP_NAME}` }, { status: 403 });
    }
    const o = await getOwner();
    if (!o) return NextResponse.json({ error: "Sign in again to carry on" }, { status: 401 });
    if (o.setUpSecond && !early) return NextResponse.json({ error: "Turn on the second sign-in step first" }, { status: 403 });
    return await run(o);
  } catch (e) {
    if (e instanceof Refuse) return NextResponse.json({ error: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong on our side. Nothing was changed." }, { status: 500 });
  }
}

/** A start link that still works. */
export async function readLink(token: string) {
  const row = await (await getDb()).ownerLinks.one({ id: tokenId(token), usedAt: null, expiresAt: { $gt: new Date() } });
  return row && { fresh: row.ownerId === null, name: row.name, email: row.email, newPhone: row.newPhone };
}
