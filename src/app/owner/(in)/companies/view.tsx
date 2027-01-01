"use client";
import { APP_NAME } from "@/lib/app";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Empty, Field, Find, matches, Tabs, useChoice } from "@/components/ui";
import { dm, dmy, local } from "@/lib/dates";
import { num, plural } from "@/lib/format";
import { OwnerForm } from "@/owner/ui/form";
import { useOwner } from "@/owner/ui/live";
import { LastSeen, StatePill } from "@/owner/ui/parts";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

type Tab = "all" | "new" | "quiet" | "paused";
export function Companies({ rows }: ViewOf<"companies">) {
  const { shell: { today } } = useOwner(), [tab, setTab] = useChoice<Tab>("tab", "all"), [sort, setSort] = useChoice<"new" | "used" | "name">("by", "new"), [find, setFind] = useState(""), [adding, setAdding] = useState(false);
  const by = { all: rows, new: rows.filter((c) => c.state === "new" || c.state === "invited"), quiet: rows.filter((c) => c.state === "quiet"), paused: rows.filter((c) => c.state === "paused") };
  const list = by[tab].filter((c) => matches(find, c.name, c.field)).sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "used" ? b.changes - a.changes : b.id - a.id));
  const since = (d: Date) => { const x = local(d).date; return x.slice(0, 4) === today.slice(0, 4) ? dm(x) : dmy(x); };
  return <>
    <OwnerTop title="Companies"><button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={14} />Add company</button></OwnerTop>
    <Tabs value={tab} onPick={setTab} items={[["all", "All", rows.length], ["new", "New", by.new.length], ["quiet", "Quiet", by.quiet.length], ["paused", "Paused", by.paused.length]]}>
      <Find label="Company or field" value={find} onChange={setFind} />
      <select className="input low auto" aria-label="Order" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="new">Newest first</option><option value="used">Most used first</option><option value="name">By name</option></select>
    </Tabs>
    {tab === "quiet" && list.length > 0 && <p className="own-say">Nobody at these companies has opened {APP_NAME} for two weeks.</p>}
    {list.length ? <div className="scroll"><table className="tbl wide two-line rows">
      <thead><tr><th style={{ width: "30%" }}>Company</th><th style={{ width: "13%" }}>Joined</th><th className="r" style={{ width: "11%" }}>People</th><th className="r" style={{ width: "15%" }}>Changes, 30 days</th><th className="r" style={{ width: "19%" }}>Last seen</th><th className="r" style={{ width: "12%" }}>Status</th></tr></thead>
      <tbody>{list.map((c) => <tr key={c.id} className="go-ph"><th className="t"><Link className="row-link" href={`/owner/companies/${c.id}`}>{c.name}</Link><span className="s">{c.field}</span><span className="ph">{plural(c.people, "person", "people")}, {plural(c.changes, "change")} in 30 days</span></th>
        <td>{since(c.createdAt)}</td><td className="r">{num(c.people)}</td><td className="r">{num(c.changes)}</td><td className="r v2 s-in"><LastSeen at={c.lastAt} online={!!c.online} /></td><td className="r v1"><StatePill state={c.state} /></td></tr>)}</tbody></table></div>
      : <Empty icon="building" title={find ? `Nothing matches "${find}"` : rows.length ? "No company here" : "No company yet"}>{!rows.length && <>Companies can set themselves up from the front page, or you can add one.<div><button className="btn primary" onClick={() => setAdding(true)}>Add company</button></div></>}</Empty>}
    {adding && <AddCompany onClose={() => setAdding(false)} />}
  </>;
}

function AddCompany({ onClose }: { onClose(): void }) {
  const { act, shell } = useOwner(), router = useRouter(), [f, set] = useState({ name: "", field: "", site: "", person: "", email: "" }), [money, setMoney] = useState(["USD", "NGN"]);
  const on = (k: keyof typeof f) => ({ value: f[k], onChange: (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value }) });
  return (
    <OwnerForm title="Add a company" sub={shell.mailbox ? "Their super admin gets an invite by email" : "You get an invite link to pass on"} submit="Add company" onClose={onClose} run={async () => {
      const out = await act("company.add", { ...f, currencies: money }, `${f.name} added, and the invite is on its way`);
      if (out.ok) router.push(`/owner/companies/${(out.result as { id: number }).id}`);
      return out;
    }}>
      <Field label="Company name" placeholder="Marlin Ridge Energy" {...on("name")} />
      <div className="grid2"><Field label="Field or asset" placeholder="Okun field" {...on("field")} /><Field label="First site" placeholder="Okun Alpha" {...on("site")} /></div>
      <div className="grid2"><Field label="Their super admin" placeholder="Tari Briggs" {...on("person")} /><Field label="Work email" type="email" placeholder="tari@company.com" {...on("email")} /></div>
      <fieldset className="ticks"><legend>Currencies they pay in</legend>{[["USD", "US dollar, $"], ["NGN", "Naira, ₦"]].map(([k, label]) => <label key={k} className="check"><input type="checkbox" checked={money.includes(k)} onChange={(e) => setMoney(e.target.checked ? [...money, k] : money.filter((x) => x !== k))} />{label}</label>)}</fieldset>
    </OwnerForm>
  );
}
