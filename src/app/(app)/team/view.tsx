"use client";
import { useState } from "react";
import type { Role } from "@/db/schema";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Find, Head, I, matches, Pill, PopLink, Tabs, useChoice } from "@/components/ui";
import { ACCESS, APPROVAL, ROLES, type Section } from "@/lib/roles";
import { dm, local, wdm } from "@/lib/dates";
import { initials, num } from "@/lib/format";

type Row = { id: number; name: string; email: string; role: Role; siteId: number | null; status: "active" | "invited" | "removed"; lastActiveAt: string | null; removedAt: string | null };
export function Team({ rows }: { rows: Row[] }) {
  const { refs: { user, sites, today, can }, act, toast } = useLive();
  const [tab, setTab] = useChoice<"active" | "removed">("tab", "active");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(0);
  const here = rows.filter((u) => u.status !== "removed"), gone = rows.filter((u) => u.status === "removed");
  const list = (tab === "removed" ? gone : [...here, ...gone]).filter((u) => matches(find, u.name, u.email));
  const admins = here.filter((u) => u.role === "Super admin" && u.status === "active");
  const run = async (id: number, action: string, payload: object, done: string) => { setBusy(id); const out = await act(action, { id, ...payload }, { done }); setBusy(0); if (!out.ok) toast(out.error); };
  const seen = (u: Row) => {
    if (u.id === user.id) return "Now";
    if (u.status === "invited") return <span className="m">Not yet</span>;
    if (!u.lastActiveAt) return <span className="m">Never</span>;
    const x = local(u.lastActiveAt);
    return x.date === today ? `Today, ${x.time}` : u.status === "removed" ? dm(x.date) : wdm(x.date);
  };
  const level = (x: string) => <span className={x === "Full" ? "green" : x === "None" ? "m" : x === "View" ? undefined : "lvl"}>{x}</span>;
  return <>
    <Top title="Team">{can.people && <PopLink m="invite" className="btn primary"><Icon name="plus" size={14} />Invite people</PopLink>}</Top>
    {can.people && admins.length === 1 && <section className="strip"><I name="alert" tone="dark-yellow" /><p><b>You are the only super admin.</b> Add another so the company is never locked out.</p></section>}
    <Tabs value={tab} onPick={setTab} items={[["active", "Active", here.length], ...(can.people ? [["removed", "Removed", gone.length] as ["removed", string, number]] : [])]}><Find label="Name or email" value={find} onChange={setFind} /></Tabs>
    {list.length ? <div className="scroll"><table className="tbl wide" style={{ "--h": "54px", minWidth: 900 } as never}>
      <thead><tr><th style={{ width: "20%" }}>Person</th><th style={{ width: "24%" }}>Email</th><th style={{ width: "16%" }}>Role</th><th style={{ width: "12%" }}>Sites</th><th style={{ width: "13%" }}>Last active</th><th className="r" style={{ width: "9%" }}>Status</th><th className="r" style={{ width: "6%" }}><span className="sr">What to do</span></th></tr></thead>
      <tbody>{list.map((u) => { const place = u.siteId ? sites.find((s) => s.id === u.siteId)?.name ?? "" : "All sites", edit = can.people && u.status !== "removed"; return (
        <tr key={u.id}><th><span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}><span className="avatar">{initials(u.name)}</span><b>{u.name}</b></span></th><td className="m">{u.email}</td>
          <td>{can.people ? <select aria-label={`Role for ${u.name}`} className="input low" style={{ width: 120 }} value={u.role} disabled={!edit || busy === u.id} onChange={(e) => run(u.id, "team.role", { role: e.target.value }, `${u.name} is now ${e.target.value}`)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select> : u.role}</td>
          <td>{edit ? <select aria-label={`Site for ${u.name}`} className="bare" value={u.siteId ?? ""} disabled={busy === u.id} onChange={(e) => run(u.id, "team.site", { siteId: e.target.value ? +e.target.value : null }, `${u.name} moved`)}><option value="">All sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select> : place}</td>
          <td>{seen(u)}</td><td className="r"><Pill tone={u.status === "active" ? "green" : u.status === "invited" ? "blue" : "red"}>{u.status === "active" ? "Active" : u.status === "invited" ? "Invited" : "Removed"}</Pill></td>
          <td className="r">{can.people && u.id !== user.id && (u.status === "removed" ? <button className="link" disabled={busy === u.id} onClick={() => run(u.id, "team.restore", {}, `${u.name} has access again`)}>Restore</button> : <span style={{ display: "inline-flex", gap: 12 }}>{u.status === "invited" && <button className="link" disabled={busy === u.id} onClick={() => run(u.id, "team.resend", {}, "Invite sent again")}>Resend</button>}<button className="link" disabled={busy === u.id} onClick={() => run(u.id, "team.remove", {}, `${u.name} lost access. You can restore it here.`)}>Remove</button></span>)}</td></tr>); })}</tbody></table></div>
      : <Empty title={find ? `Nobody matches "${find}"` : "Nobody was removed"} />}
    <section className="sec" style={{ padding: "16px 28px 18px" }}>
      <Head title="Roles and access" />
      <div className="scroll"><table className="tbl end" style={{ "--h": "42px", minWidth: 760 } as never}>
        <thead><tr><th style={{ width: "22%" }}>Area</th>{ROLES.map((r) => <th key={r} style={{ width: "13%" }}>{r}</th>)}</tr></thead>
        <tbody>{(Object.keys(ACCESS) as Section[]).map((a) => <tr key={a}><th><b>{a}</b></th>{ROLES.map((r) => <td key={r}>{level(ACCESS[a][r])}</td>)}</tr>)}
          <tr><th><b>Approval limit</b></th>{ROLES.map((r) => <td key={r}>{APPROVAL[r] === Infinity ? "No limit" : APPROVAL[r] === null ? <span className="m">None</span> : `$${num(APPROVAL[r]!)}`}</td>)}</tr></tbody></table></div>
    </section>
  </>;
}
