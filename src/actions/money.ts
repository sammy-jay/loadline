import { action, amount, day, email, find, id, maybe, Refuse, text, z, type Ctx, type Row } from "./engine";
import { APPROVAL } from "@/lib/roles";
import { emailsOf } from "@/lib/alert-kinds";
import { convert, firstWord, money } from "@/lib/format";
import { addDays, dayNumber, dm, dMonth } from "@/lib/dates";
import { can } from "@/lib/roles";

const label = (i: { number: string | null; period: string }) => (i.number ? `invoice ${i.number}` : `${i.period} invoice`);
export async function financePeople(c: Pick<Ctx, "tx" | "companyId">) {
  const all = await c.tx.users.find({ companyId: c.companyId, status: "active" }, { sort: { id: 1 } });
  const finance = all.filter((u) => u.role === "Finance");
  return finance.length ? finance : all.filter((u) => can(u.role, "Service charges", "Full"));
}

export const moneyActions = {
  "payment.record": action({
    need: ["Service charges", "Edit"],
    input: z.object({ invoiceId: id, amount: amount("the amount"), paidOn: day("the payment date"), reference: maybe(80) }),
    async run(c, i) {
      const inv = await find(c, "invoices", i.invoiceId, "The invoice");
      const con = await find(c, "contractors", inv.contractorId, "The contractor");
      const minor = Math.round(i.amount);
      const paid = (await c.tx.payments.find({ invoiceId: inv.id })).reduce((s, p) => s + p.amount, 0);
      const balance = inv.amount - paid;
      // Someone else can have recorded the same payment while this form was open.
      if (c.saw("balance") !== undefined && c.saw("balance") !== balance && balance > 0) throw new Refuse(`A payment was recorded on this invoice while you were typing. ${money(balance, con.currency)} is still owed. Check, then save again.`, 409);
      if (balance <= 0) throw new Refuse("This invoice is already settled");
      if (minor > balance) throw new Refuse(`Only ${money(balance, con.currency)} is still owed`);
      if (i.paidOn > c.on) throw new Refuse("The payment date is in the future");
      const limit = APPROVAL[c.s.user.role];
      const dollars = convert(minor, con.currency, "USD", c.s.company.fxRate) / 100;
      if (limit === null || dollars > limit) throw new Refuse(limit === null ? "Your role cannot approve payments" : `This is above your approval limit of $${limit.toLocaleString("en-US")}. Ask a super admin to record it.`, 403);
      await c.tx.payments.add({ companyId: c.companyId, invoiceId: inv.id, amount: minor, paidOn: i.paidOn, reference: i.reference, byUserId: c.s.user.id });
      const left = balance - minor;
      await c.hist("contractor", con.id, `${money(minor, con.currency)} paid on ${inv.number ?? inv.period}`);
      await c.log({
        title: `Payment recorded, ${con.name}`, sub: `Service charges, ${label(inv)}`, short: `${con.shortName} paid ${money(minor, con.currency)}`, before: `${money(balance, con.currency)} owed`, after: left ? `${money(left, con.currency)} owed` : "Settled",
        kind: "added", area: "Payments", entity: "contractor", entityId: con.id, detail: i.reference ? { rows: [{ what: "Bank reference", before: "None", after: i.reference }] } : undefined,
      });
      await c.tell("money", { title: `${con.name} was paid ${money(minor, con.currency)}`, sub: `${label(inv).replace(/^./, (x) => x.toUpperCase())}, ${left ? `${money(left, con.currency)} still owed` : "now settled"}. Recorded by ${c.s.user.name}.`, href: `/contractors/${con.id}` });
      return { left };
    },
  }),
  "invoice.add": action({
    need: ["Service charges", "Edit"],
    input: z.object({ contractorId: id, number: maybe(40), period: text("what it is for", 60), amount: amount("the amount"), dueOn: day("the due date") }),
    async run(c, i) {
      const con = await find(c, "contractors", i.contractorId, "The contractor");
      if (i.number && (await c.tx.invoices.one({ companyId: c.companyId, contractorId: con.id, number: i.number }))) throw new Refuse(`Invoice ${i.number} from ${con.name} is already in Loadline`);
      const inv = await c.tx.invoices.add({ ...i, amount: Math.round(i.amount), companyId: c.companyId });
      await c.log({ title: `Invoice added, ${con.name}`, sub: `Service charges, ${label(inv)}`, short: `${con.shortName} invoice added`, before: null, after: `${money(inv.amount, con.currency)}, due ${dm(inv.dueOn)}`, kind: "added", area: "Payments", entity: "contractor", entityId: con.id });
      return { id: inv.id };
    },
  }),
  "invoice.due": action({
    need: ["Service charges", "Edit"],
    input: z.object({ id, dueOn: day("the due date"), reason: maybe(300) }),
    async run(c, i) {
      const inv = await find(c, "invoices", i.id, "The invoice");
      i.dueOn = (await c.merge({ title: `When ${label(inv)} is due`, entity: "contractor", entityId: inv.contractorId }, { dueOn: { label: "Due date", now: inv.dueOn, mine: i.dueOn, say: (v) => dMonth(String(v)) } })).dueOn;
      if (inv.dueOn === i.dueOn && c.took) return;
      if (inv.dueOn === i.dueOn) throw new Refuse(`It is already due on ${dMonth(inv.dueOn)}`);
      const con = await find(c, "contractors", inv.contractorId, "The contractor");
      await c.tx.invoices.set({ id: inv.id }, { dueOn: i.dueOn });
      await c.log({
        title: `${con.name} due date changed`, sub: `Service charges, ${label(inv)}`, short: `${con.shortName} now due ${dm(i.dueOn)}`, before: dMonth(inv.dueOn), after: dMonth(i.dueOn), kind: "changed", area: "Payments", entity: "contractor", entityId: con.id,
        detail: { reason: i.reason ?? undefined, undo: { action: "invoice.due", payload: { id: inv.id, dueOn: inv.dueOn }, label: "Put old date back" } },
      });
    },
  }),
  "invoice.remind": action({
    need: ["Service charges", "Edit"],
    input: z.object({ id }),
    async run(c, i) {
      const inv = await find(c, "invoices", i.id, "The invoice");
      const con = await find(c, "contractors", inv.contractorId, "The contractor");
      await remind(c, inv, con, c.on);
    },
  }),
  "contractor.add": action({
    need: ["Service charges", "Edit"],
    input: z.object({
      name: text("the contractor's name"), service: text("the service"), contractNo: text("the contract number", 60), currency: z.enum(["USD", "NGN"]), contractValue: z.number({ error: "The contract value must be a number" }).min(0),
      contactName: maybe(80), contactEmail: z.union([z.literal(""), email]).optional(),
    }),
    async run(c, i) {
      const all = await c.tx.contractors.find({ companyId: c.companyId });
      if (all.some((x) => x.name.toLowerCase() === i.name.toLowerCase())) throw new Refuse(`${i.name} is already in Loadline`);
      const con = await c.tx.contractors.add({ ...i, contactEmail: i.contactEmail || null, contactRole: i.contactName ? "Contact" : null, contractValue: Math.round(i.contractValue), shortName: firstWord(i.name), companyId: c.companyId });
      await c.log({ title: `${i.name} added`, sub: `Contract ${i.contractNo}`, short: `${con.shortName} added`, before: null, after: i.service, kind: "added", area: "Contractors", entity: "contractor", entityId: con.id });
      return { id: con.id };
    },
  }),
  "contractor.message": action({
    need: ["Rentals", "Edit"],
    input: z.object({ id, subject: text("the subject"), message: text("the message", 5000) }),
    async run(c, i) {
      const con = await find(c, "contractors", i.id, "The contractor");
      if (!con.contactEmail) throw new Refuse(`There is no email address for ${con.name}`);
      await c.hist("contractor", con.id, `Message sent, ${i.subject}`);
      await c.log({ title: `Message sent to ${con.name}`, sub: i.subject, kind: "added", area: "Contractors", entity: "contractor", entityId: con.id });
      c.mail({ to: `${con.contactName} <${con.contactEmail}>`, subject: i.subject, body: i.message, entity: "contractor", entityId: con.id });
    },
  }),
};

/** Tells finance that an invoice is late. Sent once a week until it is paid. */
export async function remind(c: Pick<Ctx, "tx" | "companyId" | "mail">, inv: Row<"invoices">, con: Row<"contractors">, on: string, byItself = false) {
  const people = (await financePeople(c)).filter((u) => !byItself || emailsOf(u).on.includes("money"));
  if (!people.length) throw new Refuse("Nobody can approve payments yet. Invite someone from finance.");
  await c.tx.invoices.set({ id: inv.id }, { remindedOn: on, remindedTo: people.map((p) => p.name).join(", ") });
  for (const p of people) c.mail({ to: `${p.name} <${p.email}>`, subject: `${con.name} is waiting for payment`, body: `Hello ${firstWord(p.name)},\n\n${money(inv.amount, con.currency)} to ${con.name} (${label(inv)}) was due on ${dMonth(inv.dueOn)}.\n\nThe next reminder goes out on ${dayNumber(addDays(on, 7))} ${dMonth(addDays(on, 7)).split(" ")[1]} if it is still unpaid.\n\nLoadline`, entity: "invoice", entityId: inv.id });
}
