import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getSession, readSession, type Session } from "@/lib/auth";
import { now } from "@/lib/clock";
import { withSession } from "@/lib/http";
import { join } from "@/lib/hub";

export const dynamic = "force-dynamic";
const BEAT = 20000, GRACE = 4000;
const place = (s: Session, tab: unknown, path: unknown, pop: unknown) => (typeof tab === "string" && /^[\w-]{8,40}$/.test(tab) ? {
  id: `${s.company.id}:${s.user.id}:${tab}`,
  row: { companyId: s.company.id, userId: s.user.id, name: s.user.name, path: typeof path === "string" ? path.slice(0, 120) : "", pop: typeof pop === "string" ? pop.slice(0, 120) : "" },
} : null);

/** Stays open for as long as the tab does. Says what changed, and who else is here. */
export async function GET(req: Request) {
  const s = await getSession(), q = new URL(req.url).searchParams;
  if (!s) return NextResponse.json({ error: "Sign in again to carry on" }, { status: 401 });
  const me = place(s, q.get("tab"), q.get("path"), q.get("pop"));
  if (!me) return NextResponse.json({ error: "This request is not complete" }, { status: 400 });
  const db = await getDb(), text = new TextEncoder();
  let end = () => {};
  const body = new ReadableStream<Uint8Array>({
    async start(out) {
      let open = true, beats = 0, leave = () => {}, timer: ReturnType<typeof setInterval> | undefined;
      const send = (event: string, data: unknown) => { if (open) try { out.enqueue(text.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)); } catch { end(); } };
      const here = (more: object = {}) => db.presence.put({ id: me.id }, { ...more, at: new Date() });
      end = () => {
        if (!open) return;
        open = false; clearInterval(timer); leave();
        try { out.close(); } catch { /* It was closed from the other side. */ }
        // A reload opens a new line within a moment. Waiting for it keeps the picture on other screens from blinking.
        const left = new Date();
        setTimeout(() => void db.presence.remove({ id: me.id, at: { $lte: left } }).catch(() => {}), GRACE);
      };
      const still = async () => { if (await readSession(s.id)) return true; send("bye", {}); end(); return false; };
      try {
        await here(me.row);
        await db.users.set({ id: s.user.id }, { lastActiveAt: now() });
        const room = await join({ companyId: s.company.id, say(event, data) {
          send(event, data);
          // Someone's access may have just changed.
          if (event === "change" && (data as { entity: string | null }).entity === "user") void still().catch(() => {});
        } });
        leave = room.leave;
        if (!open) return leave();
        send("hello", { rev: room.rev, here: room.here });
        timer = setInterval(async () => {
          try {
            out.enqueue(text.encode(": still here\n\n"));
            await here();
            if (++beats % 3 === 0 && (await still())) await db.users.set({ id: s.user.id }, { lastActiveAt: now() });
          } catch { end(); }
        }, BEAT);
      } catch (e) { console.error(e); end(); }
    },
    cancel() { end(); },
  });
  req.signal.addEventListener("abort", () => end());
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}

/** Someone went to another page, or opened something. */
export const POST = (req: Request) => withSession(req, async (s) => {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>, me = place(s, b.tab, b.path, b.pop);
  if (!me) return NextResponse.json({ error: "This request is not complete" }, { status: 400 });
  await (await getDb()).presence.put({ id: me.id }, { ...me.row, at: new Date() });
  return NextResponse.json({ ok: true });
});
