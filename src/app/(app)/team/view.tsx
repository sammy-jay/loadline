"use client";
import { useState } from "react";
import type { Role } from "@/db/schema";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { RoleView } from "@/components/role-view";
import { Top } from "@/components/top";
import { Empty, Find, Head, I, matches, Pill, PopLink, Tabs, useChoice } from "@/components/ui";
import { ACCESS, APPROVAL, ROLES, sectionName, sectionsOf } from "@/lib/roles";
import { roleName } from "@/lib/sides";
import { dm, local, wdm } from "@/lib/dates";
import { initials, num } from "@/lib/format";

type Row = { id: number; name: string; email: string; role: Role; siteId: number | null; status: "active" | "invited" | "removed"; lastActiveAt: string | null; removedAt: string | null };
export function Team({ rows }: { rows: Row[] }) {
  const { refs: { user, sites, today, can, side, sides }, act, toast, others } = useLive();
  const [tab, setTab] = useChoice<"active" | "removed">("tab", "active");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(0);
  const here = rows.filter((u) => u.status !== "removed"), gone = rows.filter((u) => u.status === "removed");
  const list = (tab === "removed" ? gone : [...here, ...gone]).filter((u) => matches(find, u.name, u.email));
  const admins = here.filter((u) => u.role === "Super admin" && u.status === "active");
  const run = async (id: number, action: string, payload: object, done: string, was?: Record<string, unknown>) => { setBusy(id); const out = await act(action, { id, ...payload }, { done, was }); setBusy(0); if (!out.ok) toast(out.error, "bad"); };
  const on = new Set(others.map((x) => x.user));
  const seen = (u: Row) => {
    if (u.id === user.id || on.has(u.id)) return <span className="green">Online now</span>;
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
    {list.length ? <div className="scroll"><table className="tbl wide rows" style={{ "--h": "54px", minWidth: 900 } as never}>
      <thead><tr><th style={{ width: "20%" }}>Person</th><th style={{ width: "24%" }}>Email</th><th style={{ width: "16%" }}>Role</th><th style={{ width: "12%" }}>Sites</th><th style={{ width: "13%" }}>Last active</th><th className="r" style={{ width: "9%" }}>Status</th><th className="r" style={{ width: "6%" }}><span className="sr">What to do</span></th></tr></thead>
      <tbody>{list.map((u) => { const place = u.siteId ? sites.find((s) => s.id === u.siteId)?.name ?? "" : "All sites", edit = can.people && u.status !== "removed"; return (
        <tr key={u.id}><th className="t"><span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}><span className={`avatar${u.id === user.id ? " you" : on.has(u.id) ? " live" : ""}`}>{initials(u.name)}</span><span className="min0"><b>{u.name}</b>{u.id === user.id && <span className="m"> (you)</span>}<span className="ph wrap">{u.email}</span>{!can.people && <span className="ph">{roleName(u.role, side)}, {u.siteId ? place : "all sites"}</span>}<span className="ph">{seen(u)}</span></span></span></th><td className="m">{u.email}</td>
          <td className={can.people ? "ln" : undefined} data-l="Role">{can.people ? <select aria-label={`Role for ${u.name}`} className="input low" style={{ width: 120 }} value={u.role} disabled={!edit || busy === u.id} onChange={(e) => run(u.id, "team.role", { role: e.target.value }, `${u.name} is now ${roleName(e.target.value as Role, side)}`, { role: u.role })}>{ROLES.map((r) => <option key={r} value={r}>{roleName(r, side)}</option>)}</select> : roleName(u.role, side)}</td>
          <td className={can.people ? "ln" : undefined} data-l="Works at">{edit ? <select aria-label={`Site for ${u.name}`} className="bare" value={u.siteId ?? ""} disabled={busy === u.id} onChange={(e) => run(u.id, "team.site", { siteId: e.target.value ? +e.target.value : null }, `${u.name} moved`, { siteId: u.siteId })}><option value="">All sites</option>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select> : place}</td>
          <td>{seen(u)}</td><td className="r v1"><Pill tone={u.status === "active" ? "green" : u.status === "invited" ? "blue" : "red"}>{u.status === "active" ? "Active" : u.status === "invited" ? "Invited" : "Removed"}</Pill></td>
          <td className={`r${can.people && u.id !== user.id ? " ln" : ""}`}>{can.people && u.id !== user.id && (u.status === "removed" ? <button className="link" disabled={busy === u.id} onClick={() => run(u.id, "team.restore", {}, `${u.name} has access again`)}>Restore</button> : <span style={{ display: "inline-flex", gap: 12 }}>{u.status === "invited" && <button className="link" disabled={busy === u.id} onClick={() => run(u.id, "team.resend", {}, "Invite sent again")}>Resend</button>}<button className="link" disabled={busy === u.id} onClick={() => run(u.id, "team.remove", {}, `${u.name} lost access. You can restore it here.`)}>Remove</button></span>)}</td></tr>); })}</tbody></table></div>
      : <Empty icon="team" title={find ? `Nobody matches "${find}"` : "Nobody was removed"} />}
    <section className="sec roles-sec">
      <Head title="Roles and access" />
      <RoleView first={user.role} side={side} sides={sides} />
      <div className="scroll wide-only"><table className="tbl end" style={{ "--h": "42px", minWidth: 760 } as never}>
        <thead><tr><th style={{ width: "22%" }}>Area</th>{ROLES.map((r) => <th key={r} style={{ width: "13%" }}>{roleName(r, side)}</th>)}</tr></thead>
        <tbody>{sectionsOf(sides).map((a) => <tr key={a}><th><b>{sectionName(a, side)}</b></th>{ROLES.map((r) => <td key={r}>{level(ACCESS[a][r])}</td>)}</tr>)}
          <tr><th><b>Approval limit</b></th>{ROLES.map((r) => <td key={r}>{APPROVAL[r] === Infinity ? "No limit" : APPROVAL[r] === null ? <span className="m">None</span> : `$${num(APPROVAL[r]!)}`}</td>)}</tr></tbody></table></div>
    </section>
  </>;
}
