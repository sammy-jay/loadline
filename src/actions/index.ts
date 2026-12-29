import { eq } from "drizzle-orm";
import { action, find, id, perform, Refuse, t, z, type Actions, type Ctx } from "./engine";
import type { Session } from "@/lib/auth";
import { can } from "@/lib/roles";
import { rentalActions } from "./rentals";
import { stockActions } from "./stock";
import { agoActions } from "./ago";
import { backloadActions } from "./backload";
import { moneyActions } from "./money";
import { companyActions } from "./company";
import { importActions } from "./import";

const all: Actions = {
  ...rentalActions, ...stockActions, ...agoActions, ...backloadActions, ...moneyActions, ...companyActions, ...importActions,
  /** Puts an old value back. The log keeps both entries. */
  "activity.undo": action({
    need: "any", input: z.object({ id }),
    async run(c: Ctx, i) {
      const row = await find(c, "activity", i.id, "This entry");
      const undo = row.detail.undo;
      if (!undo || !Object.hasOwn(all, undo.action)) throw new Refuse("This change cannot be put back");
      const def = all[undo.action];
      if (def.need !== "any" && !can(c.s.user.role, def.need[0], def.need[1])) throw new Refuse("Your role cannot put this back", 403);
      const out = await def.run(c, def.input.parse(undo.payload));
      await c.tx.update(t.activity).set({ detail: { ...row.detail, undo: undefined } }).where(eq(t.activity.id, row.id));
      return out;
    },
  }),
};
export const run = (s: Session, name: string, payload: unknown, opts?: Parameters<typeof perform>[4]) => perform(all, s, name, payload, opts);
export { Refuse };
