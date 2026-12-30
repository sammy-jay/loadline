"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Panel } from "@/components/panel";
import { KV, Pill, type Tone } from "@/components/ui";
import { dmy, local, when } from "@/lib/dates";
import { initials } from "@/lib/format";
import type { State, ViewOf } from "../views";
import { OwnerForm } from "./form";
import { useOwner } from "./live";

const STATES: Record<State, [string, Tone]> = { active: ["Active", "green"], new: ["New", "blue"], quiet: ["Quiet", "yellow"], invited: ["Not joined", "grey"], paused: ["Paused", "red"] };
export const StatePill = ({ state }: { state: State }) => <Pill tone={STATES[state][1]}>{STATES[state][0]}</Pill>;
export const UserPill = ({ status }: { status: string }) => <Pill tone={status === "active" ? "green" : status === "invited" ? "blue" : "red"}>{status === "active" ? "Active" : status === "invited" ? "Invited" : "Removed"}</Pill>;
/** "Online now", "Today, 09:32" or a date. */
export function LastSeen({ at, online, never = "Never" }: { at: Date | null; online: boolean; never?: string }) {
  const { shell: { today } } = useOwner();
  if (online) return <span className="green">Online now</span>;
  if (!at) return <span className="m">{never}</span>;
  const x = local(at);
  return <>{x.date === today || x.date.slice(0, 4) === today.slice(0, 4) ? when(at, today) : dmy(x.date)}</>;
}

export type Someone = ViewOf<"company">["people"][number] & { companyId: number; company: string; paused: boolean };
export function Who({ u, more }: { u: Someone; more?: string }) {
  return <span className="with-i who"><span className={`avatar${u.online ? " live" : ""}`}>{initials(u.name)}</span><span className="min0"><b className="b5">{u.name}</b><span className="s wrap">{u.email}</span>{more && <span className="ph">{more}</span>}</span></span>;
}
/** One person, and what an owner can do for them. */
export function PersonSide({ u, onClose, here }: { u: Someone; onClose(): void; here?: boolean }) {
  const { act, toast, shell } = useOwner(), [busy, setBusy] = useState(""), [ask, setAsk] = useState<"" | "admin" | "remove">("");
  const run = async (action: string, done: string) => { setBusy(action); const out = await act(action, { id: u.id }, done); setBusy(""); if (!out.ok) toast(out.error, "bad"); };
  const removed = u.status === "removed";
  return (
    <Panel name={u.name} onClose={onClose}>
      <section>
        <div className="with-i"><span className={`avatar big${u.online ? " live" : ""}`}>{initials(u.name)}</span><div className="min0"><h2 className="side-h">{u.name}</h2><a href={`mailto:${u.email}`} className="wrap">{u.email}</a></div></div>
        <div style={{ marginTop: 16 }}>
          {!here && <KV k="Company"><Link href={`/owner/companies/${u.companyId}`}>{u.company}</Link></KV>}
          <KV k="Role">{u.role}</KV><KV k="Status"><UserPill status={u.status} /></KV><KV k="Last seen"><LastSeen at={u.lastActiveAt} online={u.online} /></KV>
        </div>
        {u.paused && !removed && <p className="note yellow" style={{ marginTop: 12 }}>{u.company} is paused, so {u.name} cannot sign in.</p>}
      </section>
      <section>
        <h3 className="side-h2">Help {u.name}</h3>
        {removed ? <button className="jump" disabled={!!busy} onClick={() => run("person.restore", `${u.name} has access again`)}><Icon name="check" size={16} /><span><b>Give access back</b><span className="s">With the same role as before</span></span></button> : <>
          <button className="jump" disabled={!!busy} onClick={() => run("person.link", u.status === "invited" ? "Invite sent" : "Password link sent")}><Icon name="mail" size={16} /><span><b>{u.status === "invited" ? "Send the invite again" : "Send a new password link"}</b><span className="s">{shell.mailbox ? `By email to ${u.email}` : "You get a link to pass on"}</span></span></button>
          {u.status === "active" && u.role !== "Super admin" && <button className="jump" disabled={!!busy} onClick={() => setAsk("admin")}><Icon name="team" size={16} /><span><b>Make super admin</b><span className="s">When their own super admin has left</span></span></button>}
          {u.status === "active" && <button className="jump" disabled={!!busy} onClick={() => run("person.signOut", `${u.name} was signed out everywhere`)}><Icon name="signOut" size={16} /><span><b>Sign out everywhere</b><span className="s">For a lost phone or laptop</span></span></button>}
          <button className="jump danger" disabled={!!busy} onClick={() => setAsk("remove")}><Icon name="close" size={16} /><span><b>Remove access</b><span className="s">What they recorded stays</span></span></button>
        </>}
        <p className="s" style={{ marginTop: 12 }}>{here ? "Their" : `${u.company}'s`} activity log shows each of these.</p>
      </section>
      {ask === "admin" && <OwnerForm title={`Make ${u.name} a super admin?`} sub={u.company} submit="Make super admin" onClose={() => setAsk("")} run={() => act("person.admin", { id: u.id }, `${u.name} is now a super admin`)}><p>They will be able to invite and remove people, approve any payment and change every setting of {u.company}. Make sure the company asked for this.</p></OwnerForm>}
      {ask === "remove" && <OwnerForm danger title={`Remove ${u.name}?`} sub={u.company} submit="Remove access" onClose={() => setAsk("")} run={() => act("person.remove", { id: u.id }, `${u.name} lost access`)}><p>They are signed out at once and cannot sign in again. Everything they recorded stays, and you can give access back later.</p></OwnerForm>}
    </Panel>
  );
}
