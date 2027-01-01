"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLive, useRefs } from "../live";
import { Icon } from "../icons";
import { closePop, Field, I, Mark, openPop, Pick, Pill, Seg } from "../ui";
import { Gone, Pop, PopForm } from "./base";
import { searchEntries, type Entry, type SearchIn } from "@/lib/search";
import { kept } from "@/lib/offline";
import { dayNumber, dmy, local, monthName, parseDate, wdm, weekday, weekdayShort } from "@/lib/dates";
import { fileSize, plural } from "@/lib/format";
import { EVERY, nextRun, type Every } from "@/lib/schedule";
import { reportOf, reportsOf } from "@/lib/reports";
import { roleName, words } from "@/lib/sides";
import { ROLES } from "@/lib/roles";
import type { ActivityRow } from "@/data/tables";
import type { ReportKey, Role } from "@/db/schema";

export function Search() {
  const router = useRouter();
  const [typed, setTyped] = useState("");
  const [where, setWhere] = useState<SearchIn>("all");
  const [hits, setHits] = useState<Entry[]>([]);
  const [at, setAt] = useState(0);
  const [state, setState] = useState<"idle" | "busy" | "copy">("idle");
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      if (!typed.trim()) { setHits([]); setState("idle"); return; }
      setState("busy");
      let found: Entry[] = [], from: typeof state = "idle";
      try {
        const r = await fetch(`/api/search?in=${where}&q=${encodeURIComponent(typed)}`);
        if (!r.ok) throw new Error();
        found = (await r.json()).results;
      } catch {
        found = searchEntries((await kept.get<{ entries: Entry[] }>("snapshot"))?.entries ?? [], typed, where);
        from = "copy";
      }
      if (live) { setHits(found); setAt(0); setState(from); }
    }, 120);
    return () => { live = false; clearTimeout(t); };
  }, [typed, where]);
  const go = (e?: Entry) => { if (e) { closePop(); router.push(e.href); } };
  const move = (by: number) => { const n = Math.min(hits.length - 1, Math.max(0, at + by)); setAt(n); list.current?.querySelectorAll(".hit")[n]?.scrollIntoView({ block: "nearest" }); };
  const word = typed.trim().split(/\s+/)[0] ?? "";
  return (
    <Pop title="Search" width={600} className="search-pop" head={
      <label className="search-head">
        <Icon name="search" size={13} />
        <input type="search" aria-label="Search everything" autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Search everything" role="combobox" aria-expanded={hits.length > 0} aria-controls="hits"
          onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); move(1); } if (e.key === "ArrowUp") { e.preventDefault(); move(-1); } if (e.key === "Enter") go(hits[at]); if (e.key === "Escape") { e.preventDefault(); closePop(); } }}
          />
        <span style={{ fontSize: 11 }} aria-live="polite">{typed.trim() && state !== "busy" ? plural(hits.length, "result") : ""}</span>
        <button type="button" className="link ph search-off" onClick={closePop}>Cancel</button>
      </label>}>
      <div className="search-in"><Seg<SearchIn> label="Search in" value={where} onPick={setWhere} items={[["all", "All"], ["name", "Name"], ["serial", "Serial number"], ["waybill", "Waybill"]]} /></div>
      <div id="hits" ref={list} role="listbox" aria-label="Results" className="hits">
        {!typed.trim() && <div className="found" style={{ paddingBottom: 8 }}>Type a name, serial number or waybill</div>}
        {typed.trim() && !hits.length && state !== "busy" && <div className="found" style={{ paddingBottom: 8 }}>Nothing matches. Try fewer letters.</div>}
        {hits.map((h, n) => (
          <div key={n} style={{ display: "contents" }}>
            {h.group !== hits[n - 1]?.group && <div className="found">{h.group}</div>}
            <button className="hit" role="option" aria-selected={n === at} tabIndex={-1} onMouseMove={() => setAt(n)} onClick={() => go(h)}>
              <I name={h.icon} /><span className="grow min0"><span className="clip" style={{ display: "block", fontWeight: 500 }}><Mark text={h.title} find={word} /></span><span className="s clip" style={{ display: "block" }}><Mark text={h.sub} find={h.title.toLowerCase().includes(word.toLowerCase()) ? "" : word} /></span></span>
              {h.pill && <Pill tone={h.tone}>{h.pill}</Pill>}
            </button>
          </div>
        ))}
      </div>
      <div className="keys"><span>Up and down to move</span><span>Enter to open</span><span>Esc to close</span>{state === "copy" && <span style={{ marginLeft: "auto" }}>From the copy on this device</span>}</div>
    </Pop>
  );
}

export function Alerts() {
  const { refs, act } = useLive();
  const router = useRouter();
  const read = () => act("alerts.read", { keys: refs.alerts.map((a) => a.key) }, { quiet: true });
  return (
    <Pop title="Alerts" foot={<><button className="btn" onClick={read} disabled={!refs.unread}>Mark all as read</button><button className="btn primary" onClick={closePop}>Close</button></>}>
      <div className="body"><div>
        {refs.alerts.map((a) => (
          <button key={a.key} className="jump" onClick={() => { if (a.modal) openPop(a.modal, { id: a.id }); else { closePop(); router.push(a.href!); } }}>
            <I name={a.icon} tone={a.tone} /><span className="grow"><b>{a.title}</b><span className="s" style={{ display: "block" }}>{a.who}</span></span><Pill tone={a.tone}>{a.pill}</Pill><I name="right" size={14} />
          </button>
        ))}
        {!refs.alerts.length && <p className="m">Nothing needs you right now.</p>}
      </div></div>
    </Pop>
  );
}

type Detail = Omit<ActivityRow, "at"> & { at: string; undo: string | null; history: { at: string; who: string; text: string }[] };
const HOME: Partial<Record<NonNullable<ActivityRow["entity"]>, [string, (id: number) => string]>> = {
  rental: ["Open hire", (x) => `/rentals?id=${x}`], stock: ["Open material", (x) => `/inventory?id=${x}`], backload: ["Open backload", (x) => `/backload/${x}`], contractor: ["Open", (x) => `/contractors/${x}`],
  file: ["Open file", (x) => `/files/${x}`], ago: ["Open AGO tracker", () => "/ago"], settings: ["Open settings", () => "/settings"], user: ["Open team", () => "/team"], import: ["Open import", (x) => `/import/${x}/done`],
};
const THING: Record<string, string> = { rental: "this hire", stock: "this material", backload: "this backload", contractor: "this contractor", file: "this file", ago: "this tank", user: "this person", settings: "the settings", import: "this import", invoice: "this invoice" };
export function ActivityDetail({ id }: { id: number }) {
  const { act } = useLive();
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch(`/api/activity/${id}`).then(async (r) => (r.ok ? setD(await r.json()) : setError((await r.json()).error))).catch(() => setError("The details need a connection")); }, [id]);
  const rows = d?.detail.rows ?? (d && (d.before || d.after) ? [{ what: d.title.replace(/ changed$/, ""), before: d.before ?? "Nothing", after: d.after ?? "Nothing" }] : []);
  const home = d?.entity ? HOME[d.entity] : undefined, party = words(useRefs().side).party.toLowerCase();
  const stamp = (x: string) => { const l = local(x); return `${wdm(l.date)}, ${l.time}`; };
  return (
    <Pop title={d?.title ?? "Details"} sub={d ? d.detail.recordSub ?? d.sub : undefined} width={560} foot={<>
      <span className="error" role="alert">{d ? error : ""}</span>
      <button className="btn" onClick={closePop}>Close</button>
      {d?.undo && <button className="btn" disabled={busy} onClick={async () => { setBusy(true); const out = await act("activity.undo", { id }, { done: "Put back" }); setBusy(false); if (out.ok) closePop(); else setError(out.error); }}>{d.undo}</button>}
      {d && home && <Link className="btn primary" href={home[1](d.entityId ?? 0)}>{d.entity === "contractor" ? `Open ${party}` : home[0]}</Link>}
    </>}>
      <div className="body">
        {!d && <p className={error ? "error" : "m"}>{error || "Loading"}</p>}
        {d && <>
          {rows.length > 0 && <div className="scroll"><table className="tbl end fits rows" style={{ "--h": "56px" } as never}>
            <thead><tr><th style={{ width: "36%" }}>What changed</th><th style={{ width: "32%" }}>Before</th><th style={{ width: "32%" }}>After</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.what}><th className="t"><b>{r.what}</b></th><td className="ln" data-l="Before">{r.before}</td><td className="ln" data-l="After"><b>{r.after}</b></td></tr>)}</tbody></table></div>}
          <div className="grid2"><div><div style={{ fontWeight: 500 }}>Changed by</div><div className="s">{[d.who, d.whoSub].filter(Boolean).join(", ")}</div></div><div><div style={{ fontWeight: 500 }}>When</div><div className="s">{(() => { const l = local(d.at); return `${weekdayShort(l.date)} ${dmy(l.date)}, ${l.time}`; })()}</div></div></div>
          {d.detail.reason && <div className="note" style={{ padding: "14px 16px" }}><div style={{ fontWeight: 500 }}>Reason given</div><div className="s">{d.detail.reason}</div></div>}
          {d.history.length > 0 && <div><h3 style={{ margin: "0 0 4px", fontSize: 12, fontWeight: 600 }}>Everything that happened to {d.entity === "contractor" ? `this ${party}` : THING[d.entity ?? "settings"]}</h3><div className="scroll"><table className="tbl end fits rows" style={{ "--h": "56px" } as never}>
            <thead><tr><th style={{ width: "30%" }}>When</th><th style={{ width: "28%" }}>Who</th><th style={{ width: "42%" }}>What</th></tr></thead>
            <tbody>{d.history.map((h, n) => <tr key={n}><th>{stamp(h.at)}</th><td>{h.who}</td><td className="t">{h.text}<span className="ph">{h.who}, {stamp(h.at)}</span></td></tr>)}</tbody></table></div></div>}
        </>}
      </div>
    </Pop>
  );
}

export function ScheduleReport({ to, id }: { to?: ReportKey; id?: number }) {
  const { refs, act, clock } = useLive();
  const [was] = useState(() => refs.schedules.find((x) => x.id === id)), old = refs.schedules.find((x) => x.id === id);
  const [f, set] = useState({
    report: old?.report ?? to ?? ("monthly" as ReportKey), every: old?.every ?? ("monday" as Every), time: old?.time ?? "07:00", PDF: old ? old.formats.includes("PDF") : true, Excel: old ? old.formats.includes("Excel") : true,
    recipients: old?.recipients.join(", ") ?? (refs.people.filter((p) => ["Manager", "Finance"].includes(p.role)).map((p) => p.email).join(", ") || refs.user.email),
  });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const next = local(nextRun(f.every, f.time, clock()));
  if (id && !old) return <Gone what="schedule" />;
  return (
    <PopForm title={old ? "Change this schedule" : "Schedule a report"} sub="It is made from the latest records each time" submit="Save schedule"
      extra={old && <button type="button" className="btn danger" onClick={async () => { const out = await act("report.unschedule", { id: old.id }, { done: `${reportOf(old.report, old.side).title} is no longer sent` }); if (out.ok) closePop(); }}>Stop sending it</button>}
      run={() => act("report.schedule", { id: old?.id, report: f.report, every: f.every, time: f.time, recipients: f.recipients.split(/[,;\s]+/).filter(Boolean), formats: (["PDF", "Excel"] as const).filter((x) => f[x]) }, { done: "Schedule saved", ...(was ? { was: { every: was.every, time: was.time, recipients: was.recipients, formats: was.formats } } : {}) })}>
      <Pick label="Report" value={f.report} onChange={on("report")} options={reportsOf(old?.side ?? refs.side).map((k) => [k, reportOf(k, old?.side ?? refs.side).title])} />
      <div className="grid2"><Pick label="Send it" value={f.every} onChange={on("every")} options={Object.entries(EVERY)} /><Pick label="At" value={f.time} onChange={on("time")} options={["07:00", "08:00", "12:00", "18:30"]} /></div>
      <Field label="Send to" value={f.recipients} onChange={on("recipients")} />
      <div><div className="b" style={{ marginBottom: 4 }}>Attach as</div><div style={{ display: "flex", flexWrap: "wrap", gap: "6px 28px" }}>{(["PDF", "Excel"] as const).map((x) => <label key={x} className="check"><input type="checkbox" checked={f[x]} onChange={(e) => set({ ...f, [x]: e.target.checked })} />{x}</label>)}</div></div>
      <div className="note" style={{ padding: "14px 16px" }}><div style={{ fontWeight: 500 }}>{old ? "Next" : "First"} one goes out {next.date === refs.today ? "today" : `on ${weekday(next.date)} ${dayNumber(next.date)} ${monthName(next.date)}`} at {next.time}</div><div className="s">People without access to money figures get a copy without them.</div></div>
    </PopForm>
  );
}

export function Invite() {
  const { refs, act, toast } = useLive();
  const [f, set] = useState({ name: "", email: "", role: "Materials" as Role, siteId: "" });
  const [link, setLink] = useState("");
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  if (link) return <InviteLink name={f.name} link={link} />;
  return (
    <PopForm title="Invite someone" submit="Send invite" stay run={async () => {
      const out = await act<{ link: string }>("team.invite", { ...f, siteId: f.siteId ? +f.siteId : null }, { quiet: true });
      if (!out.ok) return out;
      if (out.mail === "waiting") { closePop(); toast(`An invite is on its way to ${f.email}`); } else setLink(out.result.link);
    }}>
      <div className="grid2"><Field label="Name" value={f.name} onChange={on("name")} autoFocus /><Field label="Work email" type="email" value={f.email} onChange={on("email")} /></div>
      <div className="grid2"><Pick label="Role" value={f.role} onChange={on("role")} options={(["Materials", ...ROLES.filter((r) => r !== "Materials")] as Role[]).map((r): [string, string] => [r, roleName(r, refs.side)])} /><Pick label="Sites" value={f.siteId} onChange={on("siteId")} options={[["", "All sites"], ...refs.sites.map((s) => [s.id, s.name] as [number, string])]} /></div>
    </PopForm>
  );
}
/** Shown when no mail server is set up, so an invite is never lost. */
export function InviteLink({ name, link }: { name: string; link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Pop title={`${name} is invited`} foot={<><button className="btn" onClick={closePop}>Close</button><button className="btn primary" onClick={async () => { await navigator.clipboard.writeText(link); setCopied(true); }}>{copied ? "Copied" : "Copy link"}</button></>}>
      <div className="body"><p className="m">The email was not sent, because no mailbox is connected yet. Send this link to {name} yourself. It works for seven days.</p><Field label="Invite link" readOnly value={link} onFocus={(e) => e.target.select()} /></div>
    </Pop>
  );
}

type Up = { key: string; file: File; type: string; record: string; at: number; state: "waiting" | "busy" | "done" | "failed"; error?: string };
const TYPES = ["Waybill", "Photo", "Certificate", "Invoice", "Contract"];
export function Upload({ to, replaces }: { to?: string; replaces?: number }) {
  const { upload, toast, refresh } = useLive();
  const refs = useRefs();
  const [ups, setUps] = useState<Up[]>([]);
  const [expires, setExpires] = useState("");
  const [seen, setSeen] = useState("everyone");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  const known = useMemo<[string, [string, string][]][]>(() => ([
    ["Materials", refs.stock.map((x) => [`stock:${x.id}`, x.name])], ["Hires", refs.rentals.map((x) => [`rental:${x.id}`, `${x.name}, ${x.code}`])], ["Equipment", refs.equipment.map((x) => [`equipment:${x.id}`, `${x.name}, ${x.code}`])], [words(refs.side).parties, refs.contractors.map((x) => [`contractor:${x.id}`, x.name])],
    ["Backload", refs.backloads.map((x) => [`backload:${x.id}`, x.number])], ["AGO tanks", refs.tanks.map((x) => [`ago:${x.id}`, x.name])], [words(refs.side).bills, refs.invoices.map((x) => [`invoice:${x.id}`, `${refs.contractors.find((c) => c.id === x.contractorId)?.name}, ${x.number ?? x.period}`])],
  ] as [string, [string, string][]][]).filter(([, x]) => x.length), [refs]);
  // A record opened from its own page is in the list even when it is not one of the usual ones.
  const groups: typeof known = to && !known.some(([, x]) => x.some(([k]) => k === to)) ? [["This record", [[to, `This ${to.split(":")[0]}`]]], ...known] : known;
  const guess = (name: string): [string, string] => {
    const low = name.toLowerCase();
    const type = /\.(jpe?g|png)$/.test(low) ? "Photo" : /permit|certificate|inspection|licen[cs]e/.test(low) ? "Certificate" : /invoice/.test(low) ? "Invoice" : /contract|agreement/.test(low) ? "Contract" : "Waybill";
    const wb = low.match(/wb-\d+/)?.[0];
    const d = wb ? refs.deliveries.find((x) => x.waybill?.toLowerCase() === wb && x.stockId) : undefined;
    const r = refs.rentals.find((x) => x.serial && low.includes(x.serial.toLowerCase())), e = refs.equipment.find((x) => x.serial && low.includes(x.serial.toLowerCase())), b = refs.backloads.find((x) => low.includes(x.number.toLowerCase())), c = refs.contractors.find((x) => low.includes(x.shortName.toLowerCase()));
    const waste = /waste/.test(low) ? refs.contractors.find((x) => /waste/i.test(x.service)) : undefined;
    return [type, to ?? (d && refs.side === "in" ? `stock:${d.stockId}` : e ? `equipment:${e.id}` : r ? `rental:${r.id}` : b ? `backload:${b.id}` : c ?? waste ? `contractor:${(c ?? waste)!.id}` : "")];
  };
  const add = (files: FileList | null) => {
    const list = [...(files ?? [])].slice(0, replaces ? 1 : 20);
    const bad = list.find((f) => !/\.(pdf|jpe?g|png|xlsx?|csv)$/i.test(f.name) || f.size > 25 * 1024 * 1024);
    setError(bad ? `${bad.name} is not a PDF, JPG, PNG or Excel file under 25 MB` : "");
    setUps((x) => [...(replaces ? [] : x), ...list.filter((f) => f !== bad).map((file) => { const [type, record] = guess(file.name); return { key: crypto.randomUUID(), file, type, record, at: 0, state: "waiting" as const }; })]);
  };
  const change = (key: string, by: Partial<Up>) => setUps((x) => x.map((u) => (u.key === key ? { ...u, ...by } : u)));
  const left = ups.filter((u) => u.state !== "done");
  const certificate = ups.some((u) => u.type === "Certificate");
  const run = async () => {
    const until = expires ? parseDate(expires) : null;
    if (expires && !until) return setError("The expiry date is not a real date");
    if (left.some((u) => !u.record)) return setError("Pick the record each file belongs to");
    setBusy(true); setError("");
    let failed = 0;
    for (const u of left) {
      change(u.key, { state: "busy", at: 0 });
      const [entity, entityId] = u.record.split(":");
      const label = groups.flatMap(([, x]) => x).find(([k]) => k === u.record)?.[1] ?? "";
      const out = await upload(u.file, { type: u.type, entity, entityId: +entityId, expiresOn: u.type === "Certificate" ? until : null, visibility: seen, replaces, waybill: u.file.name.match(/WB-\d+/i)?.[0].toUpperCase() ?? null }, { title: `${u.type} for ${label}`, sub: fileSize(u.file.size), where: "Files" }, (n) => change(u.key, { at: n }));
      if (!out.ok) failed++;
      change(u.key, { state: out.ok ? "done" : "failed", at: out.ok ? 1 : 0, error: out.error });
    }
    setBusy(false); void refresh();
    if (!failed) { closePop(); toast(`${plural(left.length, "file")} saved`); }
  };
  return (
    <Pop title={replaces ? "Replace file" : "Upload files"} sub={replaces ? "The older version stays in the activity log" : "Each file is kept with the record you choose"} width={680}
      foot={<><span className="error" role="alert">{error}</span><button className="btn" onClick={closePop}>Cancel</button><button className="btn primary" disabled={!left.length || busy} onClick={run}>{busy ? "Saving" : left.length ? `Save ${plural(left.length, "file")}` : "Save files"}</button></>}>
      <div className="body">
        <div className={`drop${over ? " over" : ""}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}>
          <I name="upload" size={20} tone="blue" /><div className="b" style={{ fontSize: 13 }}><span className="wide-only">Drop files here</span><span className="ph">Pick a photo or a file</span></div><p className="m">PDF, JPG, PNG or Excel, up to 25 MB each</p>
          <button className="btn" onClick={() => pick.current?.click()}>Choose files</button><input ref={pick} type="file" multiple={!replaces} hidden accept=".pdf,.jpg,.jpeg,.png,.xlsx,.xls,.csv" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        </div>
        {ups.length > 0 && <div>{ups.map((u) => (
          <div key={u.key} className="up-row"><I name={u.type === "Photo" ? "photo" : "file"} size={16} tone="blue" />
            <div style={{ flex: "1 1 190px", minWidth: 0 }}><div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><span className="b clip">{u.file.name}</span><span className={`s${u.state === "failed" ? " red" : ""}`}>{u.state === "done" ? "Uploaded" : u.state === "busy" ? `${Math.round(u.at * 100)}%` : u.state === "failed" ? u.error : "Waiting"}</span></div>
              <div className="bar fine" style={{ marginTop: 5 }}><div style={{ width: `${u.at * 100}%`, background: u.state === "done" ? "var(--green)" : undefined }} /></div></div>
            {!replaces && <><div style={{ flex: "0 1 130px" }}><select className="input low" aria-label={`Type of ${u.file.name}`} value={u.type} onChange={(e) => change(u.key, { type: e.target.value })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select></div>
              <div style={{ flex: "0 1 190px" }}><select className="input low" aria-label={`Record for ${u.file.name}`} value={u.record} onChange={(e) => change(u.key, { record: e.target.value })}><option value="">Pick a record</option>{groups.map(([g, x]) => <optgroup key={g} label={g}>{x.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>)}</select></div></>}
          </div>))}</div>}
        {!replaces && <div className="grid2">{certificate && <Field label="Permit expiry date" value={expires} onChange={(e) => setExpires(e.target.value)} placeholder={`31 December ${+refs.today.slice(0, 4) + 1}`} />}
          <Pick label="Who can see these files" value={seen} onChange={(e) => setSeen(e.target.value)} options={[["everyone", "Everyone with access to the record"], ["money", "Managers and finance only"]]} /></div>}
      </div>
    </Pop>
  );
}
