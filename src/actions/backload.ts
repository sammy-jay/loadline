import { and, asc, eq } from "drizzle-orm";
import { action, amount, day, find, id, maybe, nextCode, Refuse, t, text, z, type Ctx } from "./engine";
import { local, moment } from "@/lib/dates";
import { num, plural, tonnes } from "@/lib/format";
import { lineOutcome } from "@/lib/outcome";
import { findOrAdd, move } from "./stock";
import { endHire } from "./rentals";

const linesOf = (c: Ctx, backloadId: number) => c.tx.select().from(t.backloadLines).where(eq(t.backloadLines.backloadId, backloadId)).orderBy(asc(t.backloadLines.line));
const siteOf = (c: Ctx, siteId: number) => c.s.sites.find((x) => x.id === siteId)!;
const unitName = (contents: string) => contents.replace(/,\s*\d[\d.]*\s+\w+$/, "");

export const backloadActions = {
  "backload.create": action({
    need: ["Backload", "Edit"],
    input: z.object({ vessel: text("the vessel"), fromSiteId: id, toSiteId: id, sailOn: day("the sailing date"), waybill: maybe(60), receiver: maybe(80) }),
    async run(c, i) {
      if (i.fromSiteId === i.toSiteId) throw new Refuse("Pick two different sites");
      if (![i.fromSiteId, i.toSiteId].every((x) => siteOf(c, x))) throw new Refuse("This site does not exist");
      const number = (await nextCode(c, "backloads", "BL", 1, 4))();
      const [b] = await c.tx.insert(t.backloads).values({ ...i, companyId: c.companyId, number, waybill: i.waybill ?? `WB-7${number.slice(3)}`, packedBy: c.s.user.name }).returning();
      await c.log({ title: `Backload ${number} started`, sub: `${i.vessel}, ${siteOf(c, i.fromSiteId).name} to ${siteOf(c, i.toSiteId).port}`, short: `${number} started`, before: null, after: "Packing", kind: "added", area: "Backload", entity: "backload", entityId: b.id });
      return { id: b.id, number };
    },
  }),
  "backload.addLine": action({
    need: ["Backload", "Sign"],
    input: z.object({
      id, unitNo: text("the unit number", 40), contents: text("the contents"), owner: text("the owner"), kg: amount("the weight"), reason: z.enum(["Waste", "Return", "Repair", "Off-hire"]),
      quantity: z.number().positive("The quantity must be more than zero").nullish(), stockId: id.nullish(), rentalId: id.nullish(),
    }),
    async run(c, { id: backloadId, stockId, ...i }) {
      const b = await find(c, "backloads", backloadId, "The manifest");
      if (b.status !== "packing") throw new Refuse("Units can only be added while it is being packed");
      const lines = await linesOf(c, b.id);
      if (lines.some((l) => l.unitNo.toLowerCase() === i.unitNo.toLowerCase())) throw new Refuse(`${i.unitNo} is already on this manifest`);
      const links: { fromStockId?: number; toStockId?: number; rentalId?: number | null } = {};
      if (stockId && (i.reason === "Return" || i.reason === "Repair")) {
        const s = await find(c, "stock", stockId, "The material");
        if (!i.quantity) throw new Refuse("Fill in how many go back");
        if (s.siteId === b.fromSiteId) {
          if (i.quantity > s.onHand) throw new Refuse(`Only ${num(s.onHand)} ${s.unit} on hand at ${siteOf(c, s.siteId).name}`);
          links.fromStockId = s.id;
          if (i.reason === "Return") {
            const [there] = await c.tx.select().from(t.stock).where(and(eq(t.stock.companyId, c.companyId), eq(t.stock.siteId, b.toSiteId), eq(t.stock.name, s.name)));
            if (there) links.toStockId = there.id;
          }
        } else if (i.reason === "Return") links.toStockId = s.id;
      }
      if (i.reason === "Off-hire" && i.rentalId) links.rentalId = (await find(c, "rentals", i.rentalId, "The rental")).id;
      await c.tx.insert(t.backloadLines).values({ ...i, kg: Math.round(i.kg), rentalId: null, ...links, companyId: c.companyId, backloadId: b.id, line: (lines.at(-1)?.line ?? 0) + 1 });
      await c.log({ title: `Unit ${i.unitNo} added to ${b.number}`, sub: `${i.contents}, ${tonnes(i.kg)}`, before: null, after: i.reason, kind: "added", area: "Backload", entity: "backload", entityId: b.id });
    },
  }),
  "backload.removeLine": action({
    need: ["Backload", "Sign"],
    input: z.object({ id }),
    async run(c, i) {
      const l = await find(c, "backloadLines", i.id, "The unit");
      const b = await find(c, "backloads", l.backloadId, "The manifest");
      if (b.status !== "packing") throw new Refuse("Units can only be taken off while it is being packed");
      await c.tx.delete(t.backloadLines).where(eq(t.backloadLines.id, l.id));
      const rest = await linesOf(c, b.id);
      for (const [n, x] of rest.entries()) if (x.line !== n + 1) await c.tx.update(t.backloadLines).set({ line: n + 1 }).where(eq(t.backloadLines.id, x.id));
      await c.log({ title: `Unit ${l.unitNo} taken off ${b.number}`, sub: l.contents, before: tonnes(l.kg), after: null, kind: "removed", area: "Backload", entity: "backload", entityId: b.id });
    },
  }),
  "backload.step": action({
    need: ["Backload", "Sign"],
    input: z.object({ id, to: z.enum(["packing", "checked", "loaded"]), by: text("who did it", 80) }),
    async run(c, i) {
      const b = await find(c, "backloads", i.id, "The manifest");
      const order = ["packing", "checked", "loaded"] as const;
      const from = order.indexOf(b.status as "packing"), to = order.indexOf(i.to);
      if (from < 0) throw new Refuse(`${b.number} has already sailed`);
      if (to > from + 1) throw new Refuse("It has to be checked first");
      const lines = await linesOf(c, b.id);
      if (to > 0 && !lines.length) throw new Refuse("Add at least one unit first");
      await c.tx.update(t.backloads).set({ status: i.to, ...(i.to === "checked" ? { checkedBy: i.by } : i.to === "loaded" ? { loadedBy: i.by } : { checkedBy: null, loadedBy: null }) }).where(eq(t.backloads.id, b.id));
      const label = { packing: "Packed", checked: "Checked", loaded: "Loaded" };
      await c.log({ title: `Backload ${i.to === "packing" ? "opened again" : i.to}`, sub: `${b.number}, waybill ${b.waybill}`, short: `${b.number} ${i.to === "packing" ? "opened again" : i.to}`, before: label[order[from]], after: i.to === "packing" ? "Packing" : label[i.to], kind: "changed", area: "Backload", entity: "backload", entityId: b.id });
    },
  }),
  "backload.sail": action({
    need: ["Backload", "Sign"],
    input: z.object({ id, by: text("who signs", 80), dueTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Write the time as 17:30"), dueOn: day("the arrival date"), receiver: maybe(80) }),
    async run(c, i) {
      const b = await find(c, "backloads", i.id, "The manifest");
      if (b.status !== "loaded") throw new Refuse("It has to be loaded first");
      const dueAt = moment(i.dueOn, i.dueTime);
      if (dueAt <= c.at) throw new Refuse("The arrival time has already passed");
      const from = siteOf(c, b.fromSiteId);
      const auto = `After ${i.by} signed ${b.number}`;
      for (const l of await linesOf(c, b.id)) {
        if (!l.quantity || (l.reason !== "Return" && l.reason !== "Repair")) continue;
        const repair = l.reason === "Repair";
        const title = repair ? l.contents.replace(/,\s*\d[\d.]*\s+off$/, "") : unitName(l.contents) + (/ off$/.test(l.contents) ? "" : `, ${l.contents.match(/\d[\d.]*\s+\w+$/)?.[0] ?? num(l.quantity)}`);
        const movement = repair ? "Sent for repair" : `Left ${from.name}`;
        if (l.fromStockId) {
          const s = await find(c, "stock", l.fromStockId, "The material");
          const after = await move(c, s, -l.quantity, { title, movement, note: repair ? `${num(l.quantity)} sent for repair` : `${num(l.quantity)} left on ${b.number}`, reference: b.number, by: "Automatic" });
          if (repair) await c.tx.update(t.stock).set({ atRepair: s.atRepair + l.quantity }).where(eq(t.stock.id, s.id));
          await c.log({ auto, title: `${s.shortName} ${repair ? "sent for repair" : `left ${from.name}`}`, sub: `${b.number}, unit ${l.unitNo}`, before: `${num(s.onHand)} ${s.unit}`, after: `${num(after)} ${s.unit}`, kind: "automatic", area: "Inventory", entity: "backload", entityId: b.id });
        } else {
          await c.tx.insert(t.movements).values({ companyId: c.companyId, stockId: null, title, movement, reference: b.number, quantity: -l.quantity, by: "Automatic", at: c.at });
        }
      }
      await c.tx.update(t.backloads).set({ status: "sailing", signedAt: c.at, departedAt: c.at, dueAt, sailOn: c.on, receiver: i.receiver ?? b.receiver }).where(eq(t.backloads.id, b.id));
      await c.log({ title: `${b.number} signed`, sub: `${b.vessel}, due ${local(dueAt).time}`, short: `${b.number} signed, stock updated`, before: "Loaded", after: "Sailing", kind: "changed", area: "Backload", entity: "backload", entityId: b.id });
    },
  }),
  "backload.receive": action({
    need: ["Backload", "Sign"],
    input: z.object({ id, missing: z.array(id).default([]), receivedBy: text("who received it", 80) }),
    async run(c, i) {
      const b = await find(c, "backloads", i.id, "The manifest");
      if (b.status === "received") throw new Refuse(`${b.number} was already received by ${b.receivedBy}`);
      if (b.status !== "sailing") throw new Refuse(`${b.number} has not sailed yet`);
      const [from, to] = [siteOf(c, b.fromSiteId), siteOf(c, b.toSiteId)];
      const lines = await linesOf(c, b.id);
      const auto = `After ${i.receivedBy} signed ${b.number}`;
      const gone = lines.filter((l) => i.missing.includes(l.id));
      const rentals = await c.tx.select().from(t.rentals).where(eq(t.rentals.companyId, c.companyId));
      let joined = 0;
      for (const l of lines) {
        const stock = await c.tx.select().from(t.stock).where(eq(t.stock.companyId, c.companyId));
        let outcome = lineOutcome(l, { from: from.name, to: to.name, stock, rentals });
        if (gone.includes(l)) outcome = "Missing or damaged";
        else if (l.reason === "Return" && l.quantity) {
          const s = l.toStockId ? await find(c, "stock", l.toStockId, "The material") : await findOrAdd(c, l.fromStockId ? stock.find((x) => x.id === l.fromStockId)!.name : unitName(l.contents), b.toSiteId, { unit: l.contents.match(/\d[\d.]*\s+(\w+)$/)?.[1] ?? "off" });
          const mark = l.contents.match(/\d[\d.]*\s+(\w+)$/);
          const after = await move(c, s, l.quantity, { title: mark && mark[1] !== "off" ? `${s.shortName}, ${mark[0]}` : s.shortName, movement: `Received at ${to.name}`, note: `${num(l.quantity)} received from ${b.number}`, reference: b.number, by: "Automatic" });
          outcome = `${to.name} ${num(s.onHand)} to ${num(after)}`;
          joined += l.quantity;
          await c.log({ auto, title: `${s.shortName} received at ${to.name}`, sub: `${b.number}, unit ${l.unitNo}`, before: `${num(s.onHand)} ${s.unit}`, after: `${num(after)} ${s.unit}`, kind: "automatic", area: "Inventory", entity: "stock", entityId: s.id });
        } else if (l.reason === "Off-hire" && l.rentalId) {
          const r = await endHire(c, l.rentalId, c.on, `Returned on ${b.number}`);
          outcome = `Ended rental ${r.code}`;
          await c.log({ auto, title: `${r.shortName} rental ended`, sub: `Rental ${r.code}, ${b.number}`, before: "On hire", after: "Returned", kind: "automatic", area: "Rentals", entity: "rental", entityId: r.id });
        } else if (l.reason === "Waste") outcome = "Left inventory for good";
        await c.tx.update(t.backloadLines).set({ outcome, missing: gone.includes(l) }).where(eq(t.backloadLines.id, l.id));
      }
      await c.tx.update(t.backloads).set({ status: "received", receivedAt: c.at, receivedBy: i.receivedBy }).where(eq(t.backloads.id, b.id));
      await c.log({
        title: `${b.number} received at ${to.name}`, sub: `${b.vessel}, ${plural(lines.length - gone.length, "unit")}`, short: `${b.number} received`, before: "Sailing", after: gone.length ? `${gone.length} missing or damaged` : "Received", kind: "changed", area: "Backload",
        tone: gone.length ? "red" : undefined, entity: "backload", entityId: b.id, detail: gone.length ? { rows: gone.map((l) => ({ what: l.unitNo, before: l.contents, after: "Missing or damaged" })) } : undefined,
      });
      return { joined, rentalsEnded: lines.filter((l) => l.rentalId && !gone.includes(l)).length };
    },
  }),
};
