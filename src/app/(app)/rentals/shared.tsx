"use client";
import { useState } from "react";
import type { ShareView } from "@/data/share";
import { useLive } from "@/components/live";
import { Head, Pill, PopLink } from "@/components/ui";
import { addDays, dm, local } from "@/lib/dates";

const SAID = { agreed: ["green", "Agreed"], disagreed: ["red", "Disagreed"], answered: ["blue", "Another date"], withdrawn: ["grey", "Taken back"] } as const;
/** What both companies have agreed on, step by step, with names and times. */
export function Shared({ r, edit, today }: { r: { id: number; share: ShareView | null }; edit: boolean; today: string }) {
  const { act } = useLive(), [busy, setBusy] = useState(false), [all, setAll] = useState(false), s = r.share;
  if (!s || s.stopped !== null) return (
    <section><Head title="Shared record">{edit && <PopLink m="share" id={r.id}>{s ? "Share again" : "Share"}</PopLink>}</Head>
      <p className="m">{s ? `${s.stopped || "Someone"} stopped sharing. What was agreed stays below.` : "Work from the same dates and rates as the other company, so there is nothing to argue about."}</p>
      {s && <Steps s={s} all />}</section>
  );
  const waits = s.steps.find((x) => x.status === "open"), old = !!waits && local(waits.at).date < addDays(today, -1);
  const go = async (name: string, done: string) => { setBusy(true); await act(name, { stepId: waits!.id }, { done }); setBusy(false); };
  return (
    <section>
      <Head title={`Shared with ${s.with}`}><Pill tone={waits ? "yellow" : "green"}>{waits ? (waits.mine ? "Waiting for them" : "Waiting for you") : "Both agree"}</Pill></Head>
      {waits && <div className={`note${waits.mine ? "" : " yellow"}`} style={{ margin: "4px 0 8px" }}>
        <b className="b">{waits.mine ? "You asked" : `${waits.company} asks`}:</b> {waits.text}
        {edit && <div className="acts" style={{ marginTop: 10 }}>{waits.mine ? <><button className="btn" disabled={busy || !old} title={old ? undefined : "You can remind them after a day"} onClick={() => void go("share.remind", "Reminder sent")}>Remind them</button><button className="btn" disabled={busy} onClick={() => void go("share.withdraw", "Taken back")}>Take it back</button></> : <PopLink m="answer" id={waits.id} className="btn primary">Answer</PopLink>}</div>}
      </div>}
      {(s.collectOn || s.collectNote) && <p className="s" style={{ margin: "6px 0" }}>Collection{s.collectOn ? ` on ${dm(s.collectOn)}` : ""}{s.collectNote ? `: ${s.collectNote}` : ""}</p>}
      <Steps s={s} all={all} />
      <div className="links" style={{ marginTop: 8 }}>{s.steps.length > 3 && <button className="link" onClick={() => setAll(!all)}>{all ? "Show fewer" : `All ${s.steps.length} steps`}</button>}{edit && <PopLink m="stop-share" id={s.id}>Stop sharing</PopLink>}</div>
    </section>
  );
}
function Steps({ s, all }: { s: ShareView; all: boolean }) {
  return <>{s.steps.filter((x) => x.status !== "open").slice(0, all ? 200 : 3).map((x) => { const [tone, label] = SAID[x.status as keyof typeof SAID] ?? SAID.agreed, when = (t: string) => { const l = local(new Date(t)); return `${dm(l.date)}, ${l.time}`; }; return (
    <div key={x.id} className="entry"><div className="between"><span className="min0 wrap">{x.text}</span><Pill tone={tone}>{label}</Pill></div>
      <div className="s">{x.who}, {x.company}, {when(x.at)}{x.answerWho && x.answeredAt ? `. Answered by ${x.answerWho}, ${x.answerCompany}, ${when(x.answeredAt)}` : ""}{x.reason ? `: ${x.reason}` : ""}</div></div>); })}</>;
}
