import { action, day, find, id, maybe, nextCode, Refuse, text, z } from "./engine";
import { move, qty } from "./stock";
import { APPROVAL, can } from "@/lib/roles";
import { convert, firstWord, money, num, plural } from "@/lib/format";
import { appUrl } from "@/lib/mail";

const minor = (what: string) => z.number({ error: `${what} must be a number` }).int().min(0, `${what} cannot be below zero`).max(1e13);
const currency = z.enum(["USD", "NGN"]);

export const controlActions = {
  "request.add": action({
    need: ["Requests", "Edit"],
    input: z.object({ siteId: id, what: z.enum(["hire", "buy"]), title: text("what you need", 160), quantity: z.number({ error: "The quantity must be a number" }).positive().max(1e7), unit: z.string().trim().max(20).default("off"), neededOn: day("when you need it"), days: z.number().int().min(1).max(3650).nullish(), cost: minor("The cost"), currency, reason: z.string().trim().max(1000).default(""), budgetId: id.nullish() }),
    async run(c, i) {
      if (!c.s.sites.some((x) => x.id === i.siteId)) throw new Refuse("This site does not exist");
      if (i.budgetId) await find(c, "budgets", i.budgetId, "The budget");
      const number = (await nextCode(c, "requests", "RQ", 1, 4))(), q = await c.tx.requests.add({ ...i, days: i.days ?? null, budgetId: i.budgetId ?? null, companyId: c.companyId, number, byId: c.s.user.id, by: c.s.user.name, at: c.at });
      await c.log({ title: `${number} asked for, ${i.title}`, sub: c.s.sites.find((x) => x.id === i.siteId)!.name, short: `${i.title} asked for`, before: null, after: money(i.cost, i.currency), kind: "added", area: "Requests", entity: "request", entityId: q.id });
      for (const u of await c.tx.users.find({ companyId: c.companyId, status: "active" })) if (u.id !== c.s.user.id && can(u.role, "Requests", "Full")) c.mail({ to: `${u.name} <${u.email}>`, subject: `${c.s.user.name} asks for ${i.title}`, entity: "request", entityId: q.id, body: `Hello ${firstWord(u.name)},\n\n${c.s.user.name} asks to ${i.what} ${num(i.quantity, 2)} ${i.unit === "off" ? "x " : `${i.unit} of `}${i.title}, about ${money(i.cost, i.currency)}.${i.reason ? `\n\n${i.reason}` : ""}\n\nApprove it or say no:\n${appUrl()}/requests?id=${q.id}` });
      return { id: q.id, number };
    },
  }),
  "request.decide": action({
    need: ["Requests", "Full"], input: z.object({ id, approve: z.boolean(), answer: maybe(1000) }),
    async run(c, i) {
      const q = await find(c, "requests", i.id, "The request");
      if (q.status !== "open") throw new Refuse("This request was already answered");
      if (q.byId === c.s.user.id) throw new Refuse("You asked for this yourself, so someone else has to decide", 403);
      if (!i.approve && !i.answer) throw new Refuse("Say why not");
      const limit = APPROVAL[c.s.user.role], dollars = convert(q.cost, q.currency, "USD", c.s.company.fxRate) / 100;
      if (i.approve && (limit === null || dollars > limit)) throw new Refuse(limit === null ? "Your role cannot approve spending" : `This is above your approval limit of $${limit.toLocaleString("en-US")}. Ask a super admin.`, 403);
      await c.tx.requests.set({ id: q.id }, { status: i.approve ? "approved" : "declined", decidedBy: c.s.user.name, decidedAt: c.at, answer: i.answer });
      await c.log({ title: `${q.number} ${i.approve ? "approved" : "declined"}, ${q.title}`, sub: `Asked by ${q.by}`, short: `${q.title} ${i.approve ? "approved" : "declined"}`, before: "Waiting", after: i.approve ? "Approved" : "Declined", kind: "changed", area: "Requests", entity: "request", entityId: q.id, detail: { reason: i.answer ?? undefined } });
      const u = await c.tx.users.one({ id: q.byId, companyId: c.companyId, status: "active" });
      if (u) c.mail({ to: `${u.name} <${u.email}>`, subject: `${q.title} was ${i.approve ? "approved" : "declined"}`, entity: "request", entityId: q.id, body: `Hello ${firstWord(u.name)},\n\n${c.s.user.name} ${i.approve ? "approved" : "declined"} ${q.number}, ${q.title}.${i.answer ? `\n\n${i.answer}` : ""}\n\n${appUrl()}/requests?id=${q.id}` });
    },
  }),
  "request.withdraw": action({
    need: ["Requests", "Edit"], input: z.object({ id }),
    async run(c, i) {
      const q = await find(c, "requests", i.id, "The request");
      if (q.byId !== c.s.user.id) throw new Refuse("Only the person who asked can take it back");
      if (q.status !== "open") throw new Refuse("This request was already answered");
      await c.tx.requests.set({ id: q.id }, { status: "withdrawn" });
      await c.log({ title: `${q.number} taken back, ${q.title}`, sub: "Requests", before: "Waiting", after: "Taken back", kind: "removed", area: "Requests", entity: "request", entityId: q.id });
    },
  }),
  /** Bought, or found at another site, so there is no hire to go with it. */
  "request.done": action({
    need: ["Requests", "Full"], input: z.object({ id, how: text("how it was settled", 300) }),
    async run(c, i) {
      const q = await find(c, "requests", i.id, "The request");
      if (q.status !== "approved") throw new Refuse("Only an approved request can be finished");
      await c.tx.requests.set({ id: q.id }, { status: "done", answer: i.how });
      await c.log({ title: `${q.number} finished, ${q.title}`, sub: "Requests", before: "Approved", after: i.how, kind: "changed", area: "Requests", entity: "request", entityId: q.id });
    },
  }),

  "budget.save": action({
    need: ["Service charges", "Full"],
    input: z.object({ id: id.nullish(), name: text("the name", 80), what: z.enum(["well", "project"]), amount: z.number({ error: "The budget must be a number" }).int().positive("The budget must be more than zero").max(1e13), currency, startOn: day("the start date"), endOn: day("the end date").nullish() }),
    async run(c, { id: old, ...x }) {
      const i = { ...x, endOn: x.endOn ?? null };
      if (i.endOn && i.endOn < i.startOn) throw new Refuse("The end is before the start");
      const all = await c.tx.budgets.find({ companyId: c.companyId, closedAt: null });
      if (all.some((b) => b.id !== old && b.name.toLowerCase() === i.name.toLowerCase())) throw new Refuse(`There is already a budget called ${i.name}`);
      if (old) {
        const b = await find(c, "budgets", old, "The budget");
        await c.tx.budgets.set({ id: b.id }, i);
        await c.log({ title: `Budget ${i.name} changed`, sub: "Budgets", before: money(b.amount, b.currency), after: money(i.amount, i.currency), kind: "changed", area: "Payments", entity: "budget", entityId: b.id });
        return { id: b.id };
      }
      const b = await c.tx.budgets.add({ ...i, companyId: c.companyId });
      await c.log({ title: `Budget ${i.name} added`, sub: "Budgets", before: null, after: money(i.amount, i.currency), kind: "added", area: "Payments", entity: "budget", entityId: b.id });
      return { id: b.id };
    },
  }),
  "budget.close": action({
    need: ["Service charges", "Full"], input: z.object({ id, back: z.boolean().default(false) }),
    async run(c, i) {
      const b = await find(c, "budgets", i.id, "The budget");
      await c.tx.budgets.set({ id: b.id }, { closedAt: i.back ? null : c.at });
      await c.log({ title: `Budget ${b.name} ${i.back ? "opened again" : "closed"}`, sub: "Budgets", before: i.back ? "Closed" : "Open", after: i.back ? "Open" : "Closed", kind: "changed", area: "Payments", entity: "budget", entityId: b.id });
    },
  }),

  /** A count of everything at one site. Nothing changes until someone else approved the differences. */
  "count.start": action({
    need: ["Inventory", "Edit"], input: z.object({ siteId: id }),
    async run(c, i) {
      const site = c.s.sites.find((x) => x.id === i.siteId);
      if (!site) throw new Refuse("This site does not exist");
      if (await c.tx.counts.one({ companyId: c.companyId, siteId: i.siteId, status: { $ne: "approved" } })) throw new Refuse(`A count of ${site.name} is already going on`);
      const stock = await c.tx.stock.find({ companyId: c.companyId, siteId: i.siteId }, { sort: { name: 1 } });
      if (!stock.length) throw new Refuse(`There is no stock at ${site.name} to count`);
      const n = await c.tx.counts.add({ companyId: c.companyId, siteId: i.siteId, by: c.s.user.name, byId: c.s.user.id, at: c.at, rows: stock.map((x) => ({ stockId: x.id, had: x.onHand, counted: null })) });
      await c.log({ title: `Count started at ${site.name}`, sub: "Inventory", before: null, after: plural(stock.length, "material"), kind: "added", area: "Inventory" });
      return { id: n.id };
    },
  }),
  "count.save": action({
    need: ["Inventory", "Edit"], input: z.object({ id, rows: z.array(z.object({ stockId: id, counted: z.number({ error: "Each count must be a number" }).min(0).max(1e9).nullable() })).max(5000), send: z.boolean().default(false) }),
    async run(c, i) {
      const n = await find(c, "counts", i.id, "The count");
      if (n.status !== "open") throw new Refuse("This count was already handed in");
      const by = new Map(i.rows.map((r) => [r.stockId, r.counted])), stock = new Map((await c.tx.stock.find({ companyId: c.companyId, siteId: n.siteId })).map((s) => [s.id, s.onHand]));
      // What the records say is taken at the moment of counting, so stock that moved earlier does not show as a difference.
      const rows = n.rows.map((r) => { const counted = by.has(r.stockId) ? by.get(r.stockId)! : r.counted; return { ...r, counted, had: counted !== r.counted ? stock.get(r.stockId) ?? r.had : r.had }; });
      if (i.send && !rows.some((r) => r.counted !== null)) throw new Refuse("Count at least one material first");
      await c.tx.counts.set({ id: n.id }, { rows, ...(i.send ? { status: "sent" as const, sentAt: c.at, by: c.s.user.name, byId: c.s.user.id } : {}) });
      if (i.send) await c.log({ title: `Count handed in, ${c.s.sites.find((x) => x.id === n.siteId)?.name ?? ""}`, sub: "Inventory", before: "Counting", after: `${plural(rows.filter((r) => r.counted !== null && r.counted !== r.had).length, "difference")} to approve`, kind: "changed", area: "Inventory" });
    },
  }),
  "count.approve": action({
    need: ["Inventory", "Full"], input: z.object({ id, back: z.boolean().default(false) }),
    async run(c, i) {
      const n = await find(c, "counts", i.id, "The count"), site = c.s.sites.find((x) => x.id === n.siteId)?.name ?? "";
      if (n.status !== "sent") throw new Refuse("This count is not waiting for approval");
      if (n.byId === c.s.user.id && !i.back) throw new Refuse("You counted this yourself, so someone else has to approve it", 403);
      if (i.back) { await c.tx.counts.set({ id: n.id }, { status: "open", sentAt: null }); await c.log({ title: `Count sent back, ${site}`, sub: "Inventory", before: "Handed in", after: "Counting", kind: "changed", area: "Inventory" }); return; }
      let changed = 0;
      for (const r of n.rows) {
        if (r.counted === null) continue;
        const s = await c.tx.stock.one({ id: r.stockId, companyId: c.companyId });
        if (!s) continue;
        const diff = r.counted - r.had;
        // Only the difference is put right, so what was issued after the count stays issued.
        if (diff) { await move(c, s, Math.max(diff, -s.onHand), { movement: "Counted", note: `Counted ${qty(r.counted, s.unit)}, records said ${qty(r.had, s.unit)}` }); changed++; }
        await c.tx.stock.set({ id: s.id }, { countedAt: n.sentAt ?? c.at });
      }
      await c.tx.counts.set({ id: n.id }, { status: "approved", approvedBy: c.s.user.name, approvedAt: c.at });
      await c.log({ title: `Count approved, ${site}`, sub: `Counted by ${n.by}`, before: "Handed in", after: `${plural(changed, "material")} changed`, kind: "changed", area: "Inventory" });
    },
  }),
  "count.drop": action({
    need: ["Inventory", "Edit"], input: z.object({ id }),
    async run(c, i) {
      const n = await find(c, "counts", i.id, "The count");
      if (n.status === "approved") throw new Refuse("This count is already approved");
      await c.tx.counts.remove({ id: n.id });
      await c.log({ title: `Count stopped, ${c.s.sites.find((x) => x.id === n.siteId)?.name ?? ""}`, sub: "Inventory", before: "Counting", after: "Stopped", kind: "removed", area: "Inventory" });
    },
  }),
};
