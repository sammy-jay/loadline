import type { DB } from "@/db";
import { now } from "./clock";

/** Companies start at 1, so this number is free for the owner's own pages. */
const ROOM = 0;
/** Says that something outside the companies changed: a message came in, an email failed, an owner did something. */
export const tellOwners = (tx: DB) => tx.pulse.put({ id: ROOM }, { by: null, who: "", entity: null, entityId: null, at: now() }, { rev: 1 });
