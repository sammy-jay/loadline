import { expect } from "vitest";
import { sample } from "./setup";
import { newCompany } from "@/actions/new-company";
import { Refuse, run } from "@/actions";
import { readSession } from "@/lib/auth";
import type { CompanyKind } from "@/db/schema";

/** The sample operator, with a service company and a stranger beside it. */
export async function pair() {
  const x = await sample(), ids: Record<string, number> = {};
  const company = async (key: string, name: string, kind: CompanyKind) => {
    const { co, user } = await x.db.transaction((tx) => newCompany(tx, { name, field: "Port Harcourt", site: "Trans-Amadi base", currencies: ["USD", "NGN"], kind }, { name: `${key} Boss`, email: `${key}@${key}.example`, passwordHash: "x" }));
    await x.db.sessions.add({ id: `s-${key}`, userId: user.id, expiresAt: new Date(Date.now() + 1e7) });
    ids[key] = co.id;
    return co;
  };
  await company("crest", "Crestline Lifting", "service"); await company("other", "Harbour Tools", "service");
  const who = async (key: string) => (key === "crest" || key === "other" ? (await readSession(`s-${key}`))! : x.as(key));
  const act = async <T = { id: number }>(key: string, name: string, payload: unknown) => (await run(await who(key), name, payload)).result as T;
  const refused = async (key: string, name: string, payload: unknown, says?: RegExp) => { const e = await run(await who(key), name, payload).then(() => null, (e) => e); expect(e, `${name} should be refused`).toBeInstanceOf(Refuse); if (says) expect(e.message).toMatch(says); return e as Refuse; };
  const linkIn = async (to: string) => { const m = (await x.db.messages.find({}, { sort: { id: -1 } })).find((m) => m.to.includes(to) && /\/(hire|quote)\//.test(m.body)); return m!.body.match(/\/(?:hire|quote)\/([\w-]+)/)![1]; };
  return { ...x, ids, who, act, refused, linkIn };
}
