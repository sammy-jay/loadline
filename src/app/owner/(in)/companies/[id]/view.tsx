"use client";
import { APP_NAME } from "@/lib/app";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useUnsaved } from "@/components/draft";
import { Icon } from "@/components/icons";
import { Empty, Field, Head, I, Kpi, KV, Log, PickRow, useChoice } from "@/components/ui";
import { dm, dMonthYear, local, when } from "@/lib/dates";
import { fileSize, num, plural } from "@/lib/format";
import { CompanyBilling } from "@/owner/ui/billing";
import { OwnerForm } from "@/owner/ui/form";
import { useOwner } from "@/owner/ui/live";
import { LastSeen, PersonSide, StatePill, UserPill, Who } from "@/owner/ui/parts";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

type Data = ViewOf<"company">;
export function Company({ c, kind, closing, bill, week, people, sites, note, log, ai, bytes, use }: Data) {
  const { act, toast, shell: { today } } = useOwner(), [id, pick] = useChoice<string>("person", ""), [ask, setAsk] = useState<"" | "pause" | "delete">(""), [busy, setBusy] = useState(false);
  const paused = c.state === "paused", all = people.map((u) => ({ ...u, companyId: c.id, company: c.name, paused })), sel = all.find((u) => String(u.id) === id);
  const here = all.filter((u) => u.status !== "removed"), gone = all.length - here.length;
  const resume = async () => { setBusy(true); const out = await act("company.resume", { id: c.id }, `${c.name} can sign in again`); setBusy(false); if (!out.ok) toast(out.error, "bad"); };
  return <>
    <OwnerTop title={c.name} sub={<StatePill state={c.state} />} crumb={["Companies", "/owner/companies"]}>{paused ? <button className="btn primary" disabled={busy} onClick={resume}>Give access back</button> : <button className="btn" onClick={() => setAsk("pause")}><Icon name="pause" size={14} />Pause access</button>}</OwnerTop>
    {paused && <section className="strip" style={{ background: "#fdeeec" }}><I name="pause" tone="red" /><p><b>Nobody at {c.name} can sign in.</b> {c.pausedWhy ? `They see this reason: ${c.pausedWhy}` : "They see that access is paused, without a reason."}</p></section>}
    {closing && <section className="strip"><I name="alert" tone="dark-yellow" /><p><b>{c.name} asked to close its account on {dMonthYear(local(closing).date)}.</b> Speak to them first. Then pause access and delete the company below.</p></section>}
    {!paused && !c.admins && c.state !== "invited" && <section className="strip"><I name="alert" tone="dark-yellow" /><p><b>No super admin.</b> Pick someone below and make them one, so they can invite people and change settings.</p></section>}
    <section className="kpis">
      <Kpi label="People" value={num(c.people)} note={c.online ? `${c.online} online now` : ""} />
      <Kpi label="Changes recorded" value={num(c.changes)} note={`${num(week)} in the last week`} />
      <Kpi label="Space for files" value={fileSize(bytes)} />
      {ai !== null && <Kpi label="Assistant this month" value={`$${(ai / 1e6).toFixed(2)}`} />}
      <Kpi label="With you since" value={dm(local(c.createdAt).date)} note={local(c.createdAt).date.slice(0, 4)} />
    </section>
    <div className="split">
      <div className="main">
        <section className="sec-table"><Head title="People">{gone > 0 && <span className="m">{gone} removed</span>}</Head>
          {all.length ? <div className="scroll"><table className="tbl two-line fits rows end">
            <thead><tr><th style={{ width: "44%" }}>Person</th><th style={{ width: "18%" }}>Role</th><th className="r" style={{ width: "24%" }}>Last seen</th><th className="r" style={{ width: "14%" }}>Status</th></tr></thead>
            <tbody>{[...here, ...all.filter((u) => u.status === "removed")].map((u) => <PickRow key={u.id} on={u.id === sel?.id} onPick={() => pick(u.id === sel?.id ? "" : String(u.id))}><th className="t"><button className="row-btn plain" onClick={() => pick(u.id === sel?.id ? "" : String(u.id))}><Who u={u} more={u.role} /></button></th><td>{u.role}</td><td className="r v2 s-in"><LastSeen at={u.lastActiveAt} online={u.online} /></td><td className="r v1"><UserPill status={u.status} /></td></PickRow>)}</tbody></table></div> : <Empty icon="team" title="Nobody here" />}
        </section>
        <CompanyBilling c={c} bill={bill} />
        <section className="sec"><Head title={`What they keep in ${APP_NAME}`} /><p className="m">How many of each. What is in them stays between the company and its people.</p>
          <dl className="own-use">{use.map((u) => <div key={u.label}><dt>{u.label}</dt><dd className={u.n ? undefined : "m"}>{u.n ? num(u.n) : "None"}</dd></div>)}</dl></section>
        <Danger c={c} onDelete={() => setAsk("delete")} />
      </div>
      {sel ? <PersonSide key={sel.id} u={sel} here onClose={() => pick("")} /> : <aside className="aside">
        <section><Head title="About" /><KV k="What it does">{{ operator: "Runs fields", service: "Hires out equipment", both: "Both" }[kind]}</KV><KV k="Field">{c.field}</KV><KV k="Sites">{sites.length ? sites.map((s) => s.name).join(", ") : "None"}</KV><KV k="Joined">{dMonthYear(local(c.createdAt).date)}</KV><KV k="Last seen"><LastSeen at={c.lastAt} online={!!c.online} /></KV></section>
        <Note key={c.id} id={c.id} note={note} />
        <section><Head title="Done by owners" />{log.map((x) => { const at = local(x.at); return <Log key={x.id} when={at.date === today ? at.time : dm(at.date)}>{x.title}<div className="s">{x.who}</div></Log>; })}{!log.length && <p className="m">Nothing yet.</p>}</section>
      </aside>}
    </div>
    {ask === "pause" && <Pause c={c} onClose={() => setAsk("")} />}
    {ask === "delete" && <Delete c={c} onClose={() => setAsk("")} />}
  </>;
}

/** Only owners see it. */
function Note({ id, note }: { id: number; note: Data["note"] }) {
  const { act, toast, shell: { today } } = useOwner(), [draft, setDraft] = useState<{ v: string; was: string } | null>(null), [busy, setBusy] = useState(false), v = draft?.v ?? note.text, dirty = !!draft && draft.v !== draft.was;
  useUnsaved(dirty);
  const save = async () => { setBusy(true); const out = await act("company.note", { id, note: v, was: draft!.was }, "Note saved"); setBusy(false); if (out.ok) setDraft(null); else toast(out.error, "bad"); };
  return <section><Head title="Your note"><span className="s">Only owners see this</span></Head>
    <textarea className="input" aria-label="Your note" placeholder="Who you spoke to, what they asked for" value={v} onChange={(e) => setDraft({ v: e.target.value, was: draft?.was ?? note.text })} />
    {dirty ? <div className="acts"><button className="btn primary" disabled={busy} onClick={save}>Save note</button><button className="btn" onClick={() => setDraft(null)}>Undo</button></div> : note.at && <p className="s" style={{ marginTop: 6 }}>{note.by}, {when(note.at, today)}</p>}</section>;
}
function Danger({ c, onDelete }: { c: Data["c"]; onDelete(): void }) {
  return <section className="sec own-danger"><Head title="Delete this company" /><p className="m">Removes {c.name}, its people, records and files for good. {c.state === "paused" ? "" : "Pause it first, so nobody is working in it."}</p><button className="btn danger" disabled={c.state !== "paused"} onClick={onDelete}>Delete company</button></section>;
}
function Pause({ c, onClose }: { c: Data["c"]; onClose(): void }) {
  const { act } = useOwner(), [why, setWhy] = useState("");
  return <OwnerForm title={`Pause ${c.name}?`} submit="Pause access" onClose={onClose} run={() => act("company.pause", { id: c.id, why }, `${c.name} is paused`)}>
    <p>{c.people === 1 ? "Its one person is" : `All ${plural(c.people, "person", "people")} are`} signed out now and cannot sign in until you give access back. Alerts and reports stop too. Nothing is deleted.</p>
    <Field label="Reason they see" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Optional, such as: Your account is overdue" maxLength={200} />
  </OwnerForm>;
}
function Delete({ c, onClose }: { c: Data["c"]; onClose(): void }) {
  const { act } = useOwner(), router = useRouter(), [name, setName] = useState("");
  return <OwnerForm danger title={`Delete ${c.name}?`} submit="Delete for good" ready={name.trim() === c.name} onClose={onClose} run={async () => { const out = await act("company.delete", { id: c.id, name }, `${c.name} was deleted`); if (out.ok) router.replace("/owner/companies"); return out; }}>
    <p className="note red">This cannot be undone. {plural(c.people, "account")}, every record, the activity log and all files go. Payments they made to you stay in your list.</p>
    <Field label={`Type ${c.name} to confirm`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
  </OwnerForm>;
}
