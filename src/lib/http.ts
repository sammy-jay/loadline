import { NextResponse } from "next/server";
import { getSession, type Session } from "./auth";
import { Refuse } from "@/actions/engine";
import { once } from "./once";

/** Runs an API handler for a signed-in person. Changes must come from our own pages. */
export async function withSession(req: Request, run: (s: Session) => Promise<Response>): Promise<Response> {
  try {
    if (req.method !== "GET") {
      const origin = req.headers.get("origin");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (!origin || new URL(origin).host !== host) return NextResponse.json({ error: "This request did not come from Loadline" }, { status: 403 });
    }
    const s = await getSession();
    if (!s) return NextResponse.json({ error: "Sign in again to carry on" }, { status: 401 });
    return await (req.method === "GET" ? once(() => run(s)) : run(s));
  } catch (e) {
    if (e instanceof Refuse) return NextResponse.json({ error: e.message, data: e.data }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "Something went wrong on our side. Nothing was changed." }, { status: 500 });
  }
}
