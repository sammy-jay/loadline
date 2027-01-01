import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { now } from "@/lib/clock";
import { watchAll } from "@/lib/hub";
import { getOwner, readOwner } from "@/owner/auth";

export const dynamic = "force-dynamic";
const BEAT = 20000, GATHER = 1000;

/** Says that something changed somewhere, at most once a second however busy the companies are. */
export async function GET(req: Request) {
  const o = await getOwner();
  if (!o || o.setUpSecond) return NextResponse.json({ error: "Sign in again to carry on" }, { status: 401 });
  const text = new TextEncoder();
  let end = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(out) {
      let open = true, soon: ReturnType<typeof setTimeout> | undefined, leave = () => {};
      const say = (line: string) => { if (open) try { out.enqueue(text.encode(line)); } catch { end(); } }, send = (event: string, data: unknown) => say(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      const beat = setInterval(async () => {
        say(": still here\n\n");
        try { const still = await readOwner(o.session); if (still && !still.setUpSecond) await (await getDb()).owners.set({ id: o.id }, { lastActiveAt: now() }); else { send("bye", {}); end(); } } catch { end(); }
      }, BEAT);
      end = () => { if (!open) return; open = false; clearInterval(beat); clearTimeout(soon); leave(); try { out.close(); } catch { /* It was closed from the other side. */ } };
      leave = watchAll(() => { soon ??= setTimeout(() => { soon = undefined; send("change", { rev: Date.now() }); }, GATHER); });
      send("hello", { rev: Date.now(), here: [] });
    },
    cancel() { end(); },
  });
  req.signal.addEventListener("abort", () => end());
  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
