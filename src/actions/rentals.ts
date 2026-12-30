import { action, amount, day, find, id, maybe, nextCode, Refuse, text, z } from "./engine";
import { dMonth, dMonthYear } from "@/lib/dates";
import { daysOnHire } from "@/lib/calc";
import { firstWord, money } from "@/lib/format";
import type { Ctx } from "./engine";

const shortName = (name: string) => { const s = name.split(",")[0]; return s.length > 16 ? firstWord(s) : s; };
const plan = (r: { startOn: string; dayRate: number; currency: "USD" | "NGN" }, endOn: string) => {
  const days = daysOnHire(r.startOn, endOn);
  return { days: String(days), cost: money(days * r.dayRate, r.currency) };
};
/** Ends a hire. Also used when a backload is received. */
export async function endHire(c: Ctx, rentalId: number, on: string, why: string) {
  const r = await find(c, "rentals", rentalId, "The rental");
  if (r.returnedOn) return r;
  await c.tx.rentals.set({ id: r.id }, { returnedOn: on });
  await c.hist("rental", r.id, why);
  return r;
}

export const rentalActions = {
  "rental.add": action({
    need: ["Rentals", "Edit"],
    input: z.object({
      name: text("the equipment"), contractorId: id, serial: text("the serial number", 60), waybill: maybe(60), startOn: day("the start date"), endOn: day("the planned off-hire"),
      currency: z.enum(["USD", "NGN"]), dayRate: amount("the day rate"), siteId: id.optional(),
    }),
    async run(c, i) {
      if (i.endOn < i.startOn) throw new Refuse("The off-hire date is before the start date");
      const con = await find(c, "contractors", i.contractorId, "The contractor");
      const siteId = i.siteId ?? c.s.user.siteId ?? c.s.sites.find((x) => x.kind === "field")?.id ?? c.s.sites[0]?.id;
      if (siteId && !c.s.sites.some((x) => x.id === siteId)) throw new Refuse("This site does not exist");
      const code = (await nextCode(c, "rentals", "RN", 1001, 4))();
      const r = await c.tx.rentals.add({ ...i, siteId, companyId: c.companyId, code, shortName: shortName(i.name), dayRate: Math.round(i.dayRate) });
      await c.hist("rental", r.id, `Went on hire, ${c.s.user.name}`);
      await c.log({ title: `${i.name.split(",")[0]} added`, sub: `Rental ${code}, ${con.name}`, short: `${shortName(i.name)} added`, before: null, after: `${money(r.dayRate, r.currency)} a day`, kind: "added", area: "Rentals", entity: "rental", entityId: r.id });
      return { id: r.id, code };
    },
  }),
  "rental.extend": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, endOn: day("the new off-hire date"), reason: maybe(500) }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The rental");
      if (r.returnedOn) throw new Refuse("This item has already been returned");
      i.endOn = (await c.merge({ title: `${r.name}, off-hire`, entity: "rental", entityId: r.id }, { endOn: { label: "Planned off-hire", now: r.endOn, mine: i.endOn, say: (v) => dMonthYear(String(v)) } })).endOn;
      if (i.endOn < r.startOn) throw new Refuse("The off-hire date is before the start date");
      if (i.endOn === r.endOn && c.took) return;
      if (i.endOn === r.endOn) throw new Refuse(`Off-hire is already ${dMonthYear(r.endOn)}`);
      const con = await find(c, "contractors", r.contractorId, "The contractor");
      const [a, b] = [plan(r, r.endOn), plan(r, i.endOn)];
      await c.tx.rentals.set({ id: r.id }, { endOn: i.endOn });
      await c.hist("rental", r.id, `Off-hire moved to ${dMonth(i.endOn)}`);
      await c.log({
        title: `${r.name.split(",")[0]} off-hire date changed`, sub: `Rental ${r.code}`, short: `${r.shortName} off-hire moved`, before: dMonth(r.endOn), after: dMonth(i.endOn), kind: "changed", area: "Rentals", entity: "rental", entityId: r.id,
        detail: {
          recordSub: `Rental ${r.code}, ${con.name}`, reason: i.reason ?? undefined,
          rows: [{ what: "Planned off-hire", before: dMonthYear(r.endOn), after: dMonthYear(i.endOn) }, { what: "Planned days", before: a.days, after: b.days }, { what: "Planned cost", before: a.cost, after: b.cost }],
          undo: { action: "rental.extend", payload: { id: r.id, endOn: r.endOn }, label: "Put old date back" },
        },
      });
    },
  }),
  "rental.offhire": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, to: text("who it goes to"), message: text("the message", 5000) }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The rental");
      if (r.returnedOn) throw new Refuse("This item has already been returned");
      const con = await find(c, "contractors", r.contractorId, "The contractor");
      await c.tx.rentals.set({ id: r.id }, { offHireAskedAt: c.at });
      await c.hist("rental", r.id, "Off-hire requested");
      await c.log({ title: `${r.name.split(",")[0]} off-hire requested`, sub: `Rental ${r.code}, sent to ${con.name}`, short: `${r.shortName} off-hire requested`, before: "On hire", after: "Off-hire requested", kind: "changed", area: "Rentals", entity: "rental", entityId: r.id });
      c.mail({ to: con.contactEmail ? `${i.to} <${con.contactEmail}>` : i.to, subject: `Off-hire request, ${r.name} (${r.serial})`, body: i.message, entity: "rental", entityId: r.id });
    },
  }),
  "rental.returned": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, on: day("the return date") }),
    async run(c, i) {
      const r = await find(c, "rentals", i.id, "The rental");
      if (r.returnedOn) throw new Refuse("This item has already been returned");
      if (i.on < r.startOn) throw new Refuse("The return date is before the start date");
      if (i.on > c.on) throw new Refuse("The return date is in the future");
      await endHire(c, r.id, i.on, `Returned on ${dMonth(i.on)}`);
      await c.log({ title: `${r.name.split(",")[0]} returned`, sub: `Rental ${r.code}`, short: `${r.shortName} returned`, before: "On hire", after: `Returned ${dMonth(i.on)}`, kind: "changed", area: "Rentals", entity: "rental", entityId: r.id });
    },
  }),
};
