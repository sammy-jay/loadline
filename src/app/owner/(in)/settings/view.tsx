"use client";
import { APP_NAME } from "@/lib/app";
import { useState, type ReactNode } from "react";
import { SecondStep } from "@/components/second";
import { Field, KV, Pill } from "@/components/ui";
import { when } from "@/lib/dates";
import { fileSize, initials, plural } from "@/lib/format";
import { CopyLine } from "@/owner/ui/billing";
import { OwnerForm } from "@/owner/ui/form";
import { useOwner } from "@/owner/ui/live";
import { LastSeen } from "@/owner/ui/parts";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

const Part = ({ title, about, children }: { title: string; about: string; children: ReactNode }) => <section className="set"><div><h2>{title}</h2><p className="s">{about}</p></div><div>{children}</div></section>;
type Data = ViewOf<"settings">;
export function Settings({ broken, owners, asked, devices, spare, system: y }: Data) {
  const { act, toast, shell: { me, today } } = useOwner(), [name, setName] = useState<string | null>(null), [ask, setAsk] = useState<"" | "password" | "add" | Data["owners"][number]>("");
  const rename = async () => { if (name === null || !name.trim() || name.trim() === me.name) return setName(null); const out = await act("me.name", { name }, "Your name was changed"); if (out.ok) setName(null); else toast(out.error, "bad"); };
  const late = !y.beat || Date.now() - +y.beat > 5 * 60000;
  return <>
    <OwnerTop title="Settings" />
    <Part title="You" about={devices > 1 ? `Signed in on ${plural(devices, "device")}` : "Your owner account"}>
      <div className="grid2"><Field label="Your name" value={name ?? me.name} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /><Field label="Email you sign in with" value={me.email} readOnly style={{ background: "var(--head)" }} /></div>
      <div className="acts"><button className="btn" onClick={() => setAsk("password")}>Change password</button></div>
    </Part>
    <Part title="Second sign-in step" about={spare === null ? "A code from your phone" : spare ? `${plural(spare, "spare code")} left` : "No spare codes are left. Use another phone, or the same one again, to get new ones"}>
      <SecondStep on api="/owner/api/second" swap onChange={() => window.location.assign("/owner/second-step")} />
    </Part>
    <Part title="Owners" about="People who can open this dashboard. Each of them reaches every company">
      <ul className="own-people">{owners.map((o) => <li key={o.id}><span className={`avatar${o.id === me.id ? " you" : ""}`}>{initials(o.name)}</span><span className="grow min0"><b>{o.name}{o.id === me.id && <span className="m"> (you)</span>}</b><span className="s wrap">{o.email}</span></span>{!o.step && <Pill tone="yellow">No second step yet</Pill>}<span className="s wide-only"><LastSeen at={o.lastActiveAt} online={o.id === me.id} /></span>{o.id !== me.id && <button className="link" onClick={() => setAsk(o)}>Remove</button>}</li>)}
        {asked.map((x) => <li key={x.email}><span className="avatar">{initials(x.name || x.email)}</span><span className="grow min0"><b>{x.name || x.email}</b><span className="s wrap">{x.email}</span></span><Pill tone="blue">Invited</Pill></li>)}</ul>
      <div className="acts"><button className="btn" onClick={() => setAsk("add")}>Add an owner</button></div>
    </Part>
    <Part title={`How ${APP_NAME} is running`} about="Read from the server">
      <KV k="Address">{y.url}</KV><KV k="Database">{y.where}{y.bytes !== null ? `, ${fileSize(y.bytes)}` : ""}</KV>
      <KV k="Background work">{late ? <span className="red">{y.beat ? `Stopped, last run ${when(y.beat, today)}` : "Has not run yet"}</span> : <span className="green">Running</span>}</KV><KV k="Mailbox">{y.mail ?? <span className="yellow">Not connected</span>}</KV>
      <KV k="Keys for sign-in codes">{y.scrambled ? "Kept encrypted" : <span className="yellow">Not encrypted. Set SECRET_KEY on the server</span>}</KV>
    </Part>
    <Part title="Outside alarm" about={`Tells you when ${APP_NAME} is down, from outside this server`}>
      <KV k="Last asked">{y.watchAt ? <span className={y.watched ? "green" : "yellow"}>{when(y.watchAt, today)}</span> : <span className="yellow">Never</span>}</KV>
      {!y.watched && <p className="m" style={{ margin: "10px 0" }}>{y.online ? "Give this address to an uptime service such as UptimeRobot, and let it look every five minutes. It writes to you when the answer is not 200." : `This starts to matter once ${APP_NAME} is on the internet. An uptime service then looks at this address every five minutes.`}</p>}
      <CopyLine value={`${y.url.replace(/\/$/, "")}/api/health`} label="the address to watch" />
    </Part>
    <Part title="What broke" about="The last 60 days. Names, numbers and addresses are taken out before it is kept">
      {broken.length ? <ul className="own-people">{broken.map((x) => <li key={x.id}><span className="grow min0"><b className="wrap">{x.where}</b><span className="s wrap">{x.what}</span></span><span className="s">{x.n > 1 ? `${x.n} times, last ` : ""}{when(x.at, today)}</span></li>)}</ul> : <p className="m">Nothing.</p>}
    </Part>
    {ask === "password" && <Password onClose={() => setAsk("")} />}
    {ask === "add" && <AddOwner onClose={() => setAsk("")} />}
    {typeof ask === "object" && <OwnerForm danger title={`Remove ${ask.name}?`} submit="Remove owner" onClose={() => setAsk("")} run={() => act("owner.remove", { id: ask.id }, `${ask.name} is no longer an owner`)}><p>They are signed out of this dashboard at once. If they also work at a company, that account stays as it is.</p></OwnerForm>}
  </>;
}
function Password({ onClose }: { onClose(): void }) {
  const { act } = useOwner(), [f, set] = useState({ old: "", word: "" });
  return <OwnerForm title="Change your password" sub="Your other devices are signed out" submit="Change password" onClose={onClose} run={() => act("me.password", f, "Your password was changed")}>
    <Field label="Current password" type="password" autoComplete="current-password" value={f.old} onChange={(e) => set({ ...f, old: e.target.value })} /><Field label="New password" type="password" autoComplete="new-password" placeholder="At least 12 characters" value={f.word} onChange={(e) => set({ ...f, word: e.target.value })} />
  </OwnerForm>;
}
function AddOwner({ onClose }: { onClose(): void }) {
  const { act, shell } = useOwner(), [f, set] = useState({ name: "", email: "" });
  return <OwnerForm title="Add an owner" sub={shell.mailbox ? "They get a link by email" : "You get a link to pass on"} submit="Add owner" onClose={onClose} run={() => act("owner.add", f, `A link is on its way to ${f.name}`)}>
    <p className="note yellow">An owner can pause or delete any company. Add only people you trust with that.</p>
    <Field label="Name" value={f.name} onChange={(e) => set({ ...f, name: e.target.value })} /><Field label="Email" type="email" value={f.email} onChange={(e) => set({ ...f, email: e.target.value })} />
  </OwnerForm>;
}
