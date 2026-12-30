"use client";
import { useState } from "react";
import { Empty, Find, matches, PickRow, Tabs, useChoice } from "@/components/ui";
import { plural } from "@/lib/format";
import { LastSeen, PersonSide, UserPill, Who } from "@/owner/ui/parts";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

type Tab = "all" | "online" | "invited" | "removed";
const PAGE = 100;
export function People({ rows }: ViewOf<"people">) {
  const [tab, setTab] = useChoice<Tab>("tab", "all"), [id, pick] = useChoice<string>("person", ""), [find, setFind] = useState(""), [most, setMost] = useState(PAGE);
  const by = { all: rows.filter((u) => u.status !== "removed"), online: rows.filter((u) => u.online), invited: rows.filter((u) => u.status === "invited"), removed: rows.filter((u) => u.status === "removed") };
  const list = by[tab].filter((u) => matches(find, u.name, u.email, u.company, u.role)), sel = rows.find((u) => String(u.id) === id);
  return <>
    <OwnerTop title="People" />
    <Tabs value={tab} onPick={(t) => { setTab(t); setMost(PAGE); }} items={[["all", "Everyone", by.all.length], ["online", "Online", by.online.length], ["invited", "Invited", by.invited.length], ["removed", "Removed", by.removed.length]]}><Find label="Name, email, company or role" value={find} onChange={setFind} width={250} /></Tabs>
    <div className="split">
      <div className="main">{list.length ? <><div className="scroll"><table className="tbl wide two-line rows">
        <thead><tr><th style={{ width: "34%" }}>Person</th><th style={{ width: "25%" }}>Company</th><th style={{ width: "14%" }}>Role</th><th className="r" style={{ width: "16%" }}>Last seen</th><th className="r" style={{ width: "11%" }}>Status</th></tr></thead>
        <tbody>{list.slice(0, most).map((u) => { const go = () => pick(u.id === sel?.id ? "" : String(u.id)); return <PickRow key={u.id} on={u.id === sel?.id} onPick={go}><th className="t"><button className="row-btn plain" onClick={go}><Who u={u} more={`${u.company}, ${u.role}`} /></button></th><td>{u.company}</td><td>{u.role}</td><td className="r v2 s-in"><LastSeen at={u.lastActiveAt} online={u.online} /></td><td className="r v1"><UserPill status={u.status} /></td></PickRow>; })}</tbody></table></div>
        {list.length > most && <p className="foot-link"><button className="link" onClick={() => setMost(most + PAGE)}>Show {plural(Math.min(PAGE, list.length - most), "more", "more")}</button></p>}</>
        : <Empty icon="team" title={find ? `Nobody matches "${find}"` : tab === "online" ? "Nobody is online" : tab === "invited" ? "No open invites" : tab === "removed" ? "Nobody was removed" : "Nobody yet"} />}</div>
      {sel && <PersonSide key={sel.id} u={sel} onClose={() => pick("")} />}
    </div>
  </>;
}
