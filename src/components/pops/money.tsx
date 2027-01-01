"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLive } from "../live";
import { closePop, Field, Pick } from "../ui";
import { Draft, ReadPaper } from "../assist";
import { Gone, PopForm } from "./base";
import { addDays, dMonthYear, parseDate } from "@/lib/dates";
import { firstWord, money, parseNumber } from "@/lib/format";
import { words } from "@/lib/sides";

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
type Line = { rentalId: number; text: string; from: string; to: string; days: string; amount: string };
export function AddInvoice({ id }: { id?: number }) {
  const { refs, act, upload, toast } = useLive(), [paper, setPaper] = useState<File | null>(null);
  const [f, set] = useState({ contractorId: id ?? refs.contractors[0]?.id ?? 0, number: "", period: "", amount: "", dueOn: dMonthYear(addDays(refs.today, 30)), budgetId: 0 }), [lines, setLines] = useState<Line[]>([]), [warn, setWarn] = useState("");
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const con = refs.contractors.find((c) => c.id === +f.contractorId), hires = [...refs.rentals, ...refs.ended].filter((r) => r.contractorId === +f.contractorId);
  if (!con) return <Gone what="contractor" />;
  const a = parseNumber(f.amount), due = parseDate(f.dueOn), put = (n: number, to: Partial<Line>) => setLines(lines.map((l, k) => (k === n ? { ...l, ...to } : l)));
  const sum = lines.reduce((n, l) => n + (parseNumber(l.amount) ?? 0), 0), gap = lines.length && a !== null ? Math.round((a - sum) * 100) : 0;
  return (
    <PopForm title="Add invoice" sub={id ? con.name : undefined} width={lines.length ? 600 : undefined} submit="Add invoice" run={async () => {
      if (a === null) return "Amount must be a number";
      if (!due) return "The due date is not a real date";
      const read = lines.map((l) => { const r = hires.find((h) => h.id === +l.rentalId); return { kind: r ? "hire" : "other", text: r ? r.name : l.text, rentalId: r?.id ?? null, from: r ? parseDate(l.from) : null, to: r ? parseDate(l.to) : null, days: l.days ? parseNumber(l.days) : null, amount: Math.round((parseNumber(l.amount) ?? 0) * 100) }; });
      if (read.some((l) => l.kind === "hire" && (!l.from || !l.to))) return "Each hire line needs its first and last day";
      const out = await act<{ id: number }>("invoice.add", { ...f, contractorId: +f.contractorId, budgetId: +f.budgetId || null, amount: Math.round(a * 100), dueOn: due, lines: read }, { done: "Invoice added" });
      if (out.ok && paper && out.result?.id) { const kept = await upload(paper, { type: "Invoice", entity: "invoice", entityId: out.result.id }, { title: paper.name, sub: con.name, where: "Files" }); if (!kept.ok) toast(`The invoice is saved, but its file is not. ${kept.error ?? ""}`, "bad"); }
      return out;
    }}>
      {refs.side === "in" && <ReadPaper kind="invoice" onRead={(r, file) => {
        const to = r.contractorId && !id ? r.contractorId : +f.contractorId, same = !r.contractorId || r.contractorId === to;
        setPaper(file); set({ ...f, contractorId: to, number: r.number, period: r.period, amount: r.total, dueOn: r.dueOn ? dMonthYear(r.dueOn) : "" });
        setLines(r.lines.map((l) => ({ rentalId: same ? l.rentalId : 0, text: l.text, from: l.from && dMonthYear(l.from), to: l.to && dMonthYear(l.to), days: l.days, amount: l.amount })));
        const billed = refs.contractors.find((c) => c.id === to)?.currency;
        setWarn(!same ? `This invoice looks like it is from ${r.supplier}, not from ${refs.contractors.find((c) => c.id === to)?.name}.` : r.currency && r.currency !== billed ? `This invoice is in ${r.currency}, but this contractor bills in ${billed}.` : "");
      }} />}
      {warn && <div className="note red" role="alert">{warn}</div>}
      {!id && <Pick label={words(refs.side).party} value={f.contractorId} onChange={(e) => { on("contractorId")(e); setLines([]); }} options={refs.contractors.map((c) => [c.id, c.name])} />}
      <div className="grid2"><Field label="Invoice number" value={f.number} onChange={on("number")} placeholder="KL-319" autoFocus /><Field label="For" value={f.period} onChange={on("period")} placeholder="December" /></div>
      <div className="grid2"><Field label={`Amount in ${con.currency === "USD" ? "dollars" : "naira"}`} value={f.amount} onChange={on("amount")} inputMode="decimal" /><Field label="Due on" value={f.dueOn} onChange={on("dueOn")} /></div>
      {refs.budgets.length > 0 && <Pick label="Budget" value={f.budgetId} onChange={on("budgetId")} options={[[0, "None"], ...refs.budgets.map((b): [number, string] => [b.id, b.name])]} />}
      <div className="lines">
        {lines.map((l, n) => <div key={n} className="line-row">
          <div className="grid2"><Pick label={`Line ${n + 1}`} value={l.rentalId} onChange={(e) => put(n, { rentalId: +e.target.value })} options={[...hires.map((h): [number, string] => [h.id, `${h.code}, ${h.shortName}`]), [0, "Something else"]]} />{+l.rentalId ? <Field label="Amount" value={l.amount} onChange={(e) => put(n, { amount: e.target.value })} inputMode="decimal" /> : <Field label="What for" value={l.text} onChange={(e) => put(n, { text: e.target.value })} />}</div>
          {+l.rentalId ? <div className="grid3"><Field label="First day" value={l.from} onChange={(e) => put(n, { from: e.target.value })} placeholder="1 December 2026" /><Field label="Last day" value={l.to} onChange={(e) => put(n, { to: e.target.value })} placeholder="31 December 2026" /><Field label="Days billed" value={l.days} onChange={(e) => put(n, { days: e.target.value })} inputMode="numeric" /></div> : <Field label="Amount" value={l.amount} onChange={(e) => put(n, { amount: e.target.value })} inputMode="decimal" />}
          <button type="button" className="link" onClick={() => setLines(lines.filter((_, k) => k !== n))}>Remove this line</button></div>)}
        <button type="button" className="btn" onClick={() => setLines([...lines, { rentalId: hires[0]?.id ?? 0, text: "", from: "", to: "", days: "", amount: "" }])}>{lines.length ? "Add a line" : "Add its lines, to check it against your hires"}</button>
      </div>
      {gap !== 0 && <div className="note yellow">The lines come to {money(Math.round(sum * 100), con.currency)}, which is {money(Math.abs(gap), con.currency)} {gap > 0 ? "less" : "more"} than the invoice. That can be tax.</div>}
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
  const { refs, act } = useLive(), out = refs.side === "out", party = words(refs.side).party.toLowerCase();
  const router = useRouter();
  const [f, set] = useState({ name: "", service: "", contractNo: "", currency: refs.company.currencies[0] ?? "USD", contractValue: "", contactName: "", contactEmail: "" });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  return (
    <PopForm title={`Add ${party}`} submit={`Add ${party}`} stay run={async () => {
      const v = f.contractValue ? parseNumber(f.contractValue) : 0;
      if (v === null) return "Contract value must be a number";
      const out = await act<{ id: number }>("contractor.add", { ...f, contractValue: Math.round(v * 100) }, { done: `${f.name} added` });
      if (!out.ok) return out;
      closePop(); router.push(`/contractors/${out.result.id}`);
    }}>
      <Field label="Name" value={f.name} onChange={on("name")} placeholder={out ? "Okun Energy" : "Kestrel Lifting"} autoFocus />
      <Field label={out ? "What you do for them" : "Service"} value={f.service} onChange={on("service")} placeholder="Lifting and crane crew" />
      <div className="grid2"><Field label="Contract number" value={f.contractNo} onChange={on("contractNo")} placeholder={out ? "Optional" : undefined} /><Pick label="Billed in" value={f.currency} onChange={on("currency")} options={[["USD", "US dollar"], ["NGN", "Naira"]]} /></div>
      <Field label="Contract value" value={f.contractValue} onChange={on("contractValue")} inputMode="decimal" placeholder="Optional" />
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
      <Draft kind="message" id={id} label="Turn my notes into an email" note={f.message} had={f.message} onText={(message) => set((x) => ({ ...x, message }))} />
    </PopForm>
  );
}
