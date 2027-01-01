"use client";
import { APP_NAME } from "@/lib/app";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Empty, Field, Pick, Pill, type Tone } from "@/components/ui";
import { dMonth, local, parseDate, when } from "@/lib/dates";
import { NoticeLine } from "@/components/notices";
import { OwnerForm } from "@/owner/ui/form";
import { useOwner } from "@/owner/ui/live";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

const TONES: Record<string, [string, Tone]> = { blue: ["News", "blue"], yellow: ["Take note", "yellow"], red: ["Urgent", "red"] };
export function Notices({ rows }: ViewOf<"notices">) {
  const { act, toast, shell: { today } } = useOwner(), [adding, setAdding] = useState(false), [busy, setBusy] = useState(0);
  const end = async (id: number) => { setBusy(id); const out = await act("notice.end", { id }, "The notice is gone from every page"); setBusy(0); if (!out.ok) toast(out.error, "bad"); };
  // The end is midnight after the last day.
  const last = (d: Date) => dMonth(local(new Date(+d - 60000)).date);
  return <>
    <OwnerTop title="Notices" sub="A line at the top of your clients' pages"><button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={14} />New notice</button></OwnerTop>
    {rows.length ? <div className="scroll own-gap"><table className="tbl wide two-line rows">
      <thead><tr><th style={{ width: "46%" }}>Notice</th><th style={{ width: "20%" }}>For</th><th style={{ width: "18%" }}>Shown</th><th className="r" style={{ width: "16%" }}>Status</th></tr></thead>
      <tbody>{rows.map((n) => <tr key={n.id}><th className="t"><span className="wrap b5">{n.text}</span><span className="s">{n.by}, {when(n.at, today)}</span><span className="ph">{n.to}</span></th><td>{n.to}</td><td>{n.endedAt ? "Ended early" : n.until ? `Until ${last(n.until)}` : "Until you end it"}</td><td className="r v1">{n.live ? <span className="own-live"><Pill tone={TONES[n.tone][1]}>{TONES[n.tone][0]}</Pill><button className="link" disabled={busy === n.id} onClick={() => end(n.id)}>End now</button></span> : <span className="m">Ended</span>}</td></tr>)}</tbody></table></div>
      : <Empty icon="horn" title="No notices yet">Tell every company about planned downtime or something new, or tell one company something only for them.<div><button className="btn primary" onClick={() => setAdding(true)}>New notice</button></div></Empty>}
    {adding && <NewNotice onClose={() => setAdding(false)} />}
  </>;
}
function NewNotice({ onClose }: { onClose(): void }) {
  const { act, shell } = useOwner(), [f, set] = useState({ text: "", tone: "blue" as "blue" | "yellow" | "red", companyId: "", until: "", email: false });
  return (
    <OwnerForm title="New notice" submit="Show it now" onClose={onClose} run={async () => {
      const until = f.until.trim() ? parseDate(f.until) : null;
      if (f.until.trim() && !until) return "The last day is not a real date. Write it like 7 January 2027.";
      return act("notice.add", { text: f.text, tone: f.tone, companyId: f.companyId ? +f.companyId : null, until, email: f.email }, "The notice is on their pages now");
    }}>
      <label className="field">What it says<textarea className="input" maxLength={240} value={f.text} onChange={(e) => set({ ...f, text: e.target.value })} placeholder={`${APP_NAME} is down for maintenance on Sunday from 22:00 to 23:00.`} /></label>
      <div className="grid2"><Pick label="Who sees it" value={f.companyId} onChange={(e) => set({ ...f, companyId: e.target.value })} options={[["", "Every company"], ...shell.companies.filter((c) => !c.paused).map((c) => [c.id, c.name] as [number, string])]} /><Pick label="Kind" value={f.tone} onChange={(e) => set({ ...f, tone: e.target.value as typeof f.tone })} options={Object.entries(TONES).map(([k, [label]]) => [k, label])} /></div>
      <Field label="Last day" value={f.until} onChange={(e) => set({ ...f, until: e.target.value })} placeholder="Blank keeps it until you end it" />
      {shell.mailbox && <label className="check"><input type="checkbox" checked={f.email} onChange={(e) => set({ ...f, email: e.target.checked })} />Email it to their super admins too</label>}
      <div><div className="s" style={{ marginBottom: 6 }}>How it looks</div><NoticeLine n={{ id: 0, text: f.text.trim() || "Your notice", tone: f.tone }} /></div>
    </OwnerForm>
  );
}
