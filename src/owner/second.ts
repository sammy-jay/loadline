import { Refuse } from "@/actions/refuse";
import { getDb } from "@/db";
import { now } from "@/lib/clock";
import { tellOwners } from "@/lib/owner-room";
import { checkPassword } from "@/lib/passwords";
import { qr } from "@/lib/qr";
import { confirmSecond, passSecond, startSecond } from "@/lib/second";
import type { Owner } from "./auth";

export async function turnOwnerStep(o: Owner, what: "start" | "confirm" | "off", code: string, password: string) {
  const db = await getDb();
  if (what === "off") { const me = await db.owners.one({ id: o.id }); if (!me || !(await checkPassword(password, me.passwordHash))) throw new Refuse("The password is not right"); }
  return db.transaction(async (tx) => {
    const me = await tx.owners.one({ id: o.id });
    if (!me) throw new Refuse("This account is not here any more", 404);
    if (what === "start") { const x = await startSecond(tx, me, "owners"); return { key: x.key, qr: qr(x.link) }; }
    let spare: string[] = [];
    if (what === "confirm") spare = await confirmSecond(tx, me, code, "owners");
    else { if (!(await passSecond(tx, me, code, "owners"))) throw new Refuse("This code is not right"); await tx.owners.set({ id: me.id }, { second: null }); }
    // Anyone who is in with only the password has to go through the new step.
    for (const s of await tx.ownerSessions.find({ ownerId: me.id })) if (s.id !== o.session) await tx.ownerSessions.remove({ id: s.id });
    await tx.ownerLog.add({ at: now(), ownerId: me.id, who: me.name, title: what === "confirm" ? "Turned on the second sign-in step" : "Moves the second sign-in step to another phone", sub: "Owners" });
    await tellOwners(tx);
    return { spare };
  });
}
