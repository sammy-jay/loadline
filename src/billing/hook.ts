import { after, NextResponse } from "next/server";
import { getDb, type DB } from "@/db";
import { deliver } from "@/lib/mail";

const MOST = 1024 * 1024;
/**
 * Takes a message from a payment provider. It is only read after its signature is checked, and even then it is only a hint:
 * whether something was paid is asked at the provider itself. An error makes the provider send it again.
 */
export async function hook(req: Request, real: (body: string, headers: Headers) => boolean, run: (db: DB, event: Record<string, any>) => Promise<void>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  if (Number(req.headers.get("content-length") ?? 0) > MOST) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const body = await req.text();
  if (body.length > MOST || !real(body, req.headers)) return NextResponse.json({ error: "The signature is not right" }, { status: 401 });
  try {
    const db = await getDb();
    await run(db, JSON.parse(body));
    after(async () => void (await deliver(db)));
    return NextResponse.json({ ok: true });
  } catch (e) { console.error("A message about a payment was not handled:", (e as Error).message); return NextResponse.json({ error: "Try again later" }, { status: 500 }); }
}
