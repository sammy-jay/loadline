import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { getDb } from "@/db";
import { Refuse } from "@/actions/refuse";
import { touch } from "@/actions/touch";
import { now } from "@/lib/clock";
import { allow } from "@/lib/limits";
import { checkPassword } from "@/lib/passwords";
import { qr } from "@/lib/qr";
import { confirmSecond, mustHave, passSecond, startSecond } from "@/lib/second";

/** Turns the second sign-in step on or off for the person asking. Apart from the other changes, because keys and codes must not be kept in the list of answers. */
export const POST = (req: Request) => withSession(req, async (s) => {
  const b = ((await req.json().catch(() => null)) ?? {}) as { do?: string; code?: unknown; password?: unknown }, code = String(b.code ?? "").slice(0, 20), db = await getDb();
  await allow(db, `second:${s.user.id}`, 20, 15);
  if (b.do === "off") { const u = await db.users.one({ id: s.user.id }); if (!u || !(await checkPassword(String(b.password ?? ""), u.passwordHash ?? ""))) throw new Refuse("The password is not right"); }
  const out = await db.transaction(async (tx) => {
    const u = (await tx.users.one({ id: s.user.id }))!;
    if (b.do === "start") { const x = await startSecond(tx, u); return { key: x.key, qr: qr(x.link) }; }
    if (b.do !== "confirm" && b.do !== "off") throw new Refuse("This does not exist", 404);
    const on = b.do === "confirm";
    let spare: string[] = [];
    if (on) spare = await confirmSecond(tx, u, code);
    else {
      if (!(await passSecond(tx, u, code))) throw new Refuse("This code is not right");
      if (mustHave({ role: u.role, second: null })) throw new Refuse("Super admins have to keep the second step on");
      await tx.users.set({ id: u.id }, { second: null });
    }
    await touch(tx, s.company.id, { by: u.id, who: u.name, entity: "user", entityId: u.id });
    await tx.activity.add({ companyId: s.company.id, at: now(), who: u.name, whoSub: u.role, title: `Second sign-in step turned ${on ? "on" : "off"} for ${u.name}`, sub: "Team", before: on ? "Off" : "On", after: on ? "On" : "Off", kind: "signin", area: "Team", entity: "user", entityId: u.id });
    return { spare };
  });
  return NextResponse.json(out);
});
