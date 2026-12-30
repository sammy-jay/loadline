"use client";
import Link from "next/link";
import { useState } from "react";
import { Empty, Find, matches } from "@/components/ui";
import { when } from "@/lib/dates";
import { useOwner } from "@/owner/ui/live";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

export function OwnerLog({ rows }: ViewOf<"log">) {
  const { shell: { today, companies } } = useOwner(), [find, setFind] = useState(""), list = rows.filter((x) => matches(find, x.title, x.sub, x.who)), there = new Set(companies.map((c) => c.id));
  return <>
    <OwnerTop title="Owner log" sub="Everything owners did"><Find label="Find in the log" value={find} onChange={setFind} /></OwnerTop>
    {list.length ? <div className="scroll own-gap"><table className="tbl wide two-line rows">
      <thead><tr><th style={{ width: "56%" }}>What</th><th style={{ width: "22%" }}>Who</th><th className="r" style={{ width: "22%" }}>When</th></tr></thead>
      <tbody>{list.map((x) => <tr key={x.id}><th className="t">{x.companyId && there.has(x.companyId) ? <Link className="b5" href={`/owner/companies/${x.companyId}`}>{x.title}</Link> : <span className="b5">{x.title}</span>}{x.sub && <span className="s wrap">{x.sub}</span>}<span className="ph">{x.who}</span></th><td>{x.who}</td><td className="r v1 s-in">{when(x.at, today)}</td></tr>)}</tbody></table></div>
      : <Empty icon="history" title={find ? `Nothing matches "${find}"` : "Nothing yet"}>{!find && "Pausing a company, helping someone sign in and every other step is written down here."}</Empty>}
  </>;
}
