"use client";
import { APP_NAME } from "@/lib/app";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { Panel } from "@/components/panel";
import { Empty, Find, matches, PickRow, Pill, Tabs, useChoice } from "@/components/ui";
import { when } from "@/lib/dates";
import { firstWord } from "@/lib/format";
import { useOwner } from "@/owner/ui/live";
import { OwnerTop } from "@/owner/ui/shell";
import type { ViewOf } from "@/owner/views";

export function Messages({ rows }: ViewOf<"messages">) {
  const { act, toast, shell: { today } } = useOwner(), [tab, setTab] = useChoice<"open" | "done">("tab", "open"), [id, pick] = useChoice<string>("message", ""), [find, setFind] = useState("");
  const open = rows.filter((m) => !m.done), done = rows.filter((m) => m.done), list = (tab === "open" ? open : done).filter((m) => matches(find, m.name, m.email, m.company, m.text)), sel = rows.find((m) => String(m.id) === id);
  const mark = async (to: boolean) => { const out = await act("letter.done", { id: sel!.id, done: to }, to ? "Moved to answered" : "Moved back to open"); if (out.ok) pick(""); else toast(out.error, "bad"); };
  return <>
    <OwnerTop title="Messages" sub="From the contact page" />
    <Tabs value={tab} onPick={(t) => { setTab(t); pick(""); }} items={[["open", "Open", open.length], ["done", "Answered", done.length]]}><Find label="Name, company or words" value={find} onChange={setFind} width={230} /></Tabs>
    <div className="split">
      <div className="main">{list.length ? <div className="scroll"><table className="tbl wide two-line fits rows">
        <thead><tr><th style={{ width: "30%" }}>From</th><th style={{ width: "50%" }}>Message</th><th className="r" style={{ width: "20%" }}>Sent</th></tr></thead>
        <tbody>{list.map((m) => { const go = () => pick(m.id === sel?.id ? "" : String(m.id)); return <PickRow key={m.id} on={m.id === sel?.id} onPick={go}><th className="t"><button className="row-btn" onClick={go}>{m.name}</button><span className="s">{m.company || m.email}</span><span className="ph clip-2">{m.text}</span></th><td><span className="clip-2">{m.text}</span></td><td className="r v1 s-in">{when(m.at, today)}</td></PickRow>; })}</tbody></table></div>
        : <Empty icon="message" title={find ? `Nothing matches "${find}"` : tab === "open" ? "Nobody is waiting for an answer" : "Nothing answered yet"}>{!find && tab === "open" && "Messages from the contact page show here as they arrive."}</Empty>}</div>
      {sel && <Panel name={`Message from ${sel.name}`} onClose={() => pick("")}>
        <section><h2 className="side-h">{sel.name}</h2><p className="s wrap">{sel.company && <>{sel.company}<br /></>}<a href={`mailto:${sel.email}`}>{sel.email}</a><br />{when(sel.at, today)}</p>{sel.done && <p style={{ marginTop: 8 }}><Pill tone="green">Answered</Pill></p>}</section>
        <section><p className="own-letter">{sel.text}</p>
          <div className="acts"><a className={`btn${sel.done ? "" : " primary"}`} href={`mailto:${sel.email}?subject=${encodeURIComponent(`Your question about ${APP_NAME}`)}&body=${encodeURIComponent(`Hello ${firstWord(sel.name)},\n\n\n\nYou wrote:\n${sel.text.slice(0, 1200)}`)}`}><Icon name="mail" size={14} />Reply by email</a><button className="btn" onClick={() => mark(!sel.done)}>{sel.done ? "Move back to open" : "Mark as answered"}</button></div>
          <p className="s" style={{ marginTop: 10 }}>Reply opens your own email program. Messages are kept for 180 days.</p></section>
      </Panel>}
    </div>
  </>;
}
