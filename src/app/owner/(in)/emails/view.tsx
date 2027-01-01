"use client";
import { APP_NAME } from "@/lib/app";
import { useState } from "react";
import { Empty, Find, I, matches, Pill, Tabs, useChoice, type Tone } from "@/components/ui";
import { when } from "@/lib/dates";
import { useOwner } from "@/owner/ui/live";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

const STATUS: Record<string, [string, Tone]> = { sent: ["Sent", "green"], waiting: ["Waiting", "yellow"], sending: ["Sending", "yellow"], failed: ["Not sent", "red"], kept: ["Only kept", "grey"] };
export function Emails({ box, rows }: ViewOf<"emails">) {
  const { act, toast, shell: { today, me } } = useOwner(), [tab, setTab] = useChoice<"all" | "failed" | "waiting">("tab", "all"), [find, setFind] = useState(""), [busy, setBusy] = useState(0);
  const by = { all: rows, failed: rows.filter((m) => m.status === "failed"), waiting: rows.filter((m) => m.status === "waiting" || m.status === "sending") }, list = by[tab].filter((m) => matches(find, m.to, m.company, m.subject));
  const run = async (n: number, action: string, payload: object, done: string) => { setBusy(n); const out = await act(action, payload, done); setBusy(0); if (!out.ok) toast(out.error, "bad"); };
  return <>
    <OwnerTop title="Emails" sub={box ? `Sent from ${box.from}` : "No mailbox yet"}>{box && <button className="btn" disabled={busy === -1} onClick={() => run(-1, "mail.test", {}, `Sent to ${me.email}`)}>{busy === -1 ? "Sending" : "Send me a test"}</button>}</OwnerTop>
    {!box && <section className="strip"><I name="mail" tone="dark-yellow" /><p><b>No mailbox is connected, so nothing goes out.</b> Fill in SMTP_USER, SMTP_PASS and MAIL_FROM in the .env file on the server, then start {APP_NAME} again. Until then you get links to pass on by hand.</p></section>}
    <Tabs value={tab} onPick={setTab} items={[["all", "Latest", rows.length], ["failed", "Not sent", by.failed.length], ["waiting", "Waiting", by.waiting.length]]}><Find label="Person or company" value={find} onChange={setFind} /></Tabs>
    {list.length ? <div className="scroll"><table className="tbl wide two-line rows">
      <thead><tr><th style={{ width: "26%" }}>Email</th><th style={{ width: "32%" }}>To</th><th style={{ width: "18%" }}>When</th><th className="r" style={{ width: "24%" }}>Status</th></tr></thead>
      <tbody>{list.map((m) => <tr key={m.id}><th className="t"><b className="b5">{m.subject}</b><span className="s">{m.company || APP_NAME}</span><span className="ph wrap">{m.to}</span><span className="ph">{when(m.at, today)}</span>{m.error && m.status !== "sent" && <span className="ph red">{m.error}</span>}</th><td className="wrap">{m.to}</td><td>{when(m.at, today)}</td>
        <td className="r v1"><span className="own-live"><Pill tone={STATUS[m.status][1]}>{STATUS[m.status][0]}</Pill>{m.again && <button className="link" disabled={busy === m.id} onClick={() => run(m.id, "mail.again", { id: m.id }, "It is on its way again")}>Try again</button>}</span>{m.error && m.status !== "sent" && <span className="s own-why">{m.error}</span>}</td></tr>)}</tbody></table></div>
      : <Empty icon="mail" title={find ? `Nothing matches "${find}"` : tab === "failed" ? "Every email arrived" : tab === "waiting" ? "Nothing is waiting" : "No emails yet"} />}
    {list.length > 0 && <p className="foot-link s">The newest 300. You see where each went and whether it arrived, not what it said.</p>}
  </>;
}
