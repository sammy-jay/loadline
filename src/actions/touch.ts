import type { DB } from "@/db";
import type { Entity } from "@/db/schema";
import { now } from "@/lib/clock";

type Touch = { by: number | null; who: string; entity?: Entity | null; entityId?: number | null };
/** Tells every open page of the company that something changed. Also makes two changes at once wait for each other, across servers. */
export const touch = async (tx: DB, companyId: number, by: Touch) => (await tx.pulse.put({ id: companyId }, { entity: null, entityId: null, ...by, at: now() }, { rev: 1 })).rev;
