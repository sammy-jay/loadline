"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLive } from "../live";
import { closePop, Field, Pick } from "../ui";
import { Gone, PopForm } from "./base";
import { addDays, dMonthYear, parseDate } from "@/lib/dates";
import { firstWord, money, parseNumber } from "@/lib/format";

export function Payment({ id }: { id?: number }) {
  const { refs, act } = useLive();
  const { invoices, contractors } = refs;
  const [invoiceId, setInvoice] = useState(id ?? invoices[0]?.id ?? 0);
  const inv = invoices.find((x) => x.id === invoiceId);
  const [f, set] = useState({ amount: inv ? String(inv.balance / 100) : "", paidOn: dMonthYear(refs.today), reference: "" });
  const [seen, setSeen] = useState(inv?.balance);
  if (!inv) return <Gone what="invoice" />;
  const name = (x: typeof inv) => `${contractors.find((c) => c.id === x.contractorId)?.name}, ${x.number ?? x.period}`;
  const a = parseNumber(f.amount), on = parseDate(f.paidOn), left = a === null ? 0 : inv.balance - Math.round(a * 100);
  return (
    <PopForm title="Record payment" sub={id ? name(inv) : undefined} submit="Record payment" run={async () => {
      if (a === null) return "Amount must be a number";
      if (!on) return "The payment date is not a real date";
      if (seen !== inv.balance) { setSeen(inv.balance); return `A payment was recorded on this invoice while you were typing. ${money(inv.balance, inv.currency)} is still owed. Check, then save again.`; }
      return act("payment.record", { invoiceId, amount: Math.round(a * 100), paidOn: on, reference: f.reference }, { done: left > 0 ? "Payment recorded" : "Paid in full", was: { balance: seen } });
    }}>
      {!id && <Pick label="Invoice" value={invoiceId} onChange={(e) => { const n = invoices.find((x) => x.id === +e.target.value)!; setInvoice(n.id); setSeen(n.balance); set({ ...f, amount: String(n.balance / 100) }); }} options={invoices.map((x) => [x.id, `${name(x)}, ${money(x.balance, x.currency)}`])} />}
      <div className="grid2"><Field label={`Amount in ${inv.currency === "USD" ? "dollars" : "naira"}`} value={f.amount} onChange={(e) => set({ ...f, amount: e.target.value })} inputMode="decimal" autoFocus /><Field label="Paid on" value={f.paidOn} onChange={(e) => set({ ...f, paidOn: e.target.value })} /></div>
      <Field label="Bank reference" value={f.reference} onChange={(e) => set({ ...f, reference: e.target.value })} placeholder="Optional" />
      <div className={`note${left < 0 ? " red" : ""}`}>{a === null ? `${money(inv.balance, inv.currency)} is owed` : left === 0 ? "This settles the full balance." : left > 0 ? `${money(left, inv.currency)} will still be owed.` : `Only ${money(inv.balance, inv.currency)} is owed.`}</div>
    </PopForm>
  );
}
export function AddInvoice({ id }: { id?: number }) {
  const { refs, act } = useLive();
  const [f, set] = useState({ contractorId: id ?? refs.contractors[0]?.id ?? 0, number: "", period: "", amount: "", dueOn: dMonthYear(addDays(refs.today, 30)) });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const con = refs.contractors.find((c) => c.id === +f.contractorId);
  if (!con) return <Gone what="contractor" />;
  const a = parseNumber(f.amount), due = parseDate(f.dueOn);
  return (
    <PopForm title="Add invoice" sub={id ? con.name : undefined} submit="Add invoice" run={async () => (a === null ? "Amount must be a number" : !due ? "The due date is not a real date" : act("invoice.add", { ...f, contractorId: +f.contractorId, amount: Math.round(a * 100), dueOn: due }, { done: "Invoice added" }))}>
      {!id && <Pick label="Contractor" value={f.contractorId} onChange={on("contractorId")} options={refs.contractors.map((c) => [c.id, c.name])} />}
      <div className="grid2"><Field label="Invoice number" value={f.number} onChange={on("number")} placeholder="KL-319" autoFocus /><Field label="For" value={f.period} onChange={on("period")} placeholder="December" /></div>
      <div className="grid2"><Field label={`Amount in ${con.currency === "USD" ? "dollars" : "naira"}`} value={f.amount} onChange={on("amount")} inputMode="decimal" /><Field label="Due on" value={f.dueOn} onChange={on("dueOn")} /></div>
    </PopForm>
  );
}
export function ChangeDue({ id }: { id: number }) {
  const { refs, act } = useLive();
  const inv = refs.invoices.find((x) => x.id === id);
  const [f, set] = useState({ dueOn: inv ? dMonthYear(inv.dueOn) : "", reason: "" }), [was] = useState(inv?.dueOn);
  if (!inv) return <Gone what="invoice" />;
  const due = parseDate(f.dueOn);
  return (
    <PopForm title="Change due date" sub={`${refs.contractors.find((c) => c.id === inv.contractorId)?.name}, ${inv.number ?? inv.period}`} submit="Save new date" run={async () => (due ? act("invoice.due", { id, dueOn: due, reason: f.reason }, { was: { dueOn: was } }) : "The due date is not a real date")}>
      <Field label="Due on" value={f.dueOn} onChange={(e) => set({ ...f, dueOn: e.target.value })} autoFocus />
      <Field label="Reason" value={f.reason} onChange={(e) => set({ ...f, reason: e.target.value })} placeholder="Optional, kept in the activity log" />
    </PopForm>
  );
}
export function AddContractor() {
  const { refs, act } = useLive();
  const router = useRouter();
  const [f, set] = useState({ name: "", service: "", contractNo: "", currency: refs.company.currencies[0] ?? "USD", contractValue: "", contactName: "", contactEmail: "" });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title="Add contractor" submit="Add contractor" stay run={async () => {
      const v = f.contractValue ? parseNumber(f.contractValue) : 0;
      if (v === null) return "Contract value must be a number";
      const out = await act<{ id: number }>("contractor.add", { ...f, contractValue: Math.round(v * 100) }, { done: `${f.name} added` });
      if (!out.ok) return out;
      closePop(); router.push(`/contractors/${out.result.id}`);
    }}>
      <Field label="Name" value={f.name} onChange={on("name")} placeholder="Kestrel Lifting" autoFocus />
      <Field label="Service" value={f.service} onChange={on("service")} placeholder="Lifting and crane crew" />
      <div className="grid2"><Field label="Contract number" value={f.contractNo} onChange={on("contractNo")} /><Pick label="Billed in" value={f.currency} onChange={on("currency")} options={[["USD", "US dollar"], ["NGN", "Naira"]]} /></div>
      <Field label="Contract value" value={f.contractValue} onChange={on("contractValue")} inputMode="decimal" />
      <div className="grid2"><Field label="Contact person" value={f.contactName} onChange={on("contactName")} placeholder="Optional" /><Field label="Contact email" type="email" value={f.contactEmail} onChange={on("contactEmail")} placeholder="Optional" /></div>
    </PopForm>
  );
}
export function MessageContractor({ id }: { id: number }) {
  const { refs, act } = useLive();
  const con = refs.contractors.find((c) => c.id === id);
  const [f, set] = useState({ subject: "", message: con ? `Hello ${firstWord(con.contactName ?? "there")},\n\n\n\nThank you,\n${refs.user.name}\n${refs.company.name}` : "" });
  if (!con) return <Gone what="contractor" />;
  return (
    <PopForm title="Send a message" sub={`${con.contactName ? `${con.contactName}, ` : ""}${con.name}`} submit="Send message" run={() => act("contractor.message", { id, ...f }, { done: "Message sent" })}>
      <Field label="Subject" value={f.subject} onChange={(e) => set({ ...f, subject: e.target.value })} autoFocus />
      <label className="field">Message<textarea className="input" style={{ height: 200, padding: 10 }} value={f.message} onChange={(e) => set({ ...f, message: e.target.value })} /></label>
    </PopForm>
  );
}
