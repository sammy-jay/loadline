"use client";
import { APP_NAME } from "@/lib/app";
import { useEffect, useState } from "react";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Head, I, Pick, Pill, PopLink } from "@/components/ui";
import { kept } from "@/lib/offline";
import { dm, local } from "@/lib/dates";
import { fileSize } from "@/lib/format";

const WORKS = ["See and search everything saved on this device", "Add stock and check backload", "Record AGO received and each day's use", "Count and issue stock", "Add photos and waybills"];
const NEEDS = ["Approve or record payments", "Change the exchange rate", "Invite people or change access", "Import from Excel", "Send emails and reminders"];
export function Sync() {
  const { refs, online, since, savedAt, waiting, flush, save, settle, resolve, toast } = useLive();
  const [busy, setBusy] = useState(false), [site, setSite] = useState("all"), [days, setDays] = useState("30"), [used, setUsed] = useState<number | null>(null);
  useEffect(() => { void kept.get<string>("site").then((v) => v && setSite(v)); void kept.get<string>("days").then((v) => v && setDays(v)); }, []);
  useEffect(() => { void navigator.storage?.estimate?.().then((e) => setUsed(e.usage ?? null)); }, [savedAt, waiting]);
  const stuck = waiting.filter((w) => w.state !== "waiting").length;
  const time = (iso: string) => { const l = local(iso); return l.date === refs.today ? l.time : `${dm(l.date)}, ${l.time}`; };
  const keep = async (k: "site" | "days", v: string) => { (k === "site" ? setSite : setDays)(v); await kept.put(k, v); if (online) { await save(); toast("The copy on this device was updated"); } else toast("The copy is updated when you are back online"); };
  const bytes = waiting.reduce((n, w) => n + w.bytes, 0);
  return <>
    <Top title="Offline changes" sub={online ? (waiting.length ? "You are connected" : "You are connected. Every change is saved.") : `No connection${since ? ` since ${since}` : ""}. ${APP_NAME} checks again by itself.`}>
      <button className="btn primary" disabled={busy} onClick={async () => { setBusy(true); await flush(); if (navigator.onLine) await save(); setBusy(false); }}>{busy ? "Trying" : online ? "Update now" : "Try now"}</button></Top>
    <section className="sec-row"><div className="figs"><div><div className="s">Changes waiting</div><div className="fig">{waiting.length}</div></div><div><div className="s">Needs a decision</div><div className={`fig${stuck ? " red" : ""}`}>{stuck}</div></div><div><div className="s">To send</div><div className="fig">{bytes ? fileSize(bytes) : "Nothing"}</div></div><div><div className="s">Last saved copy</div><div className="fig">{savedAt ?? "None yet"}</div></div></div></section>
    <section className="sec-table"><Head title="Waiting to be sent" />
      {!waiting.length ? <Empty title="Nothing is waiting">Changes you make without a connection show here until they are sent.</Empty> : <div className="scroll"><table className="tbl end rows" style={{ "--h": "44px" } as never}>
        <thead><tr><th style={{ width: "34%" }}>Change</th><th style={{ width: "22%" }}>Where</th><th style={{ width: "16%" }}>Made by</th><th style={{ width: "12%" }}>Time</th><th className="r" style={{ width: "16%" }}>Status</th></tr></thead>
        <tbody>{waiting.map((w) => <tr key={w.id}><th className="t"><div className="b5">{w.title}</div><div className="s">{w.sub || (w.kind === "file" ? fileSize(w.bytes) : "")}</div><span className="ph">{w.where}, {time(w.madeAt)}</span></th><td>{w.where}</td><td>{w.by}</td><td>{time(w.madeAt)}</td>
          <td className={`r ${w.state === "waiting" ? "v1" : "ln"}`}>{w.conflict?.kind === "fields" && w.state === "conflict" ? <button className="link" onClick={() => void resolve(w.id)}>Choose which to keep</button> : w.state === "conflict" ? <PopLink m="conflict" id={w.id}>Choose which to keep</PopLink> : w.state === "refused" ? <span title={w.error}><span className="red" style={{ whiteSpace: "normal" }}>{w.error}</span> <button className="link" onClick={() => void settle(w.id)}>Remove it</button></span> : <Pill>Waiting</Pill>}</td></tr>)}</tbody>
      </table></div>}</section>
    <div className="thirds">
      <section className="sec-table"><Head title="Works without a connection" /><ul>{WORKS.map((x) => <li key={x}><I name="check" tone="green" size={14} />{x}</li>)}</ul></section>
      <section className="sec-table"><Head title="Needs a connection" /><ul>{NEEDS.map((x) => <li key={x}><I name="offline" size={14} />{x}</li>)}</ul></section>
      <section className="sec-table"><Head title="Kept on this device" /><div style={{ display: "grid", gap: 14, marginTop: 12 }}>
        <Pick label="Sites" value={site} onChange={(e) => void keep("site", e.target.value)} options={[...[...refs.sites].sort((a, b) => (a.kind === b.kind ? a.id - b.id : a.kind === "field" ? -1 : 1)).map((s): [string, string] => [String(s.id), s.name]), ["all", "All sites"]]} />
        <Pick label="Records from" value={days} onChange={(e) => void keep("days", e.target.value)} options={[["30", "The last 30 days"], ["90", "The last 90 days"], ["365", "This year"]]} />
        <p className="m">{used ? `Using ${fileSize(used)}. ` : ""}Signing out removes the saved copy.</p></div></section>
    </div>
  </>;
}
