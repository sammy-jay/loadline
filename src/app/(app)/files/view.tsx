"use client";
import Link from "next/link";
import { useState } from "react";
import { Icon } from "@/components/icons";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Empty, Find, I, matches, Pill, PopLink, Seg, useChoice } from "@/components/ui";
import { addDays, dayOrToday, daysBetween, dm, dmy } from "@/lib/dates";
import { fileSize, plural } from "@/lib/format";

type Row = { id: number; name: string; type: string; bytes: number | null; missing: boolean; label: string; sub: string; href: string | null; addedBy: string | null; addedOn: string | null; expiresOn: string | null; keys: string };
type Chase = { id: number; asked: boolean; who: string; name: string; state: string; days: number; reach: boolean };
export const fileKind = (name: string, type: string) => (type === "Photo" ? "Photo" : /\.pdf$/i.test(name) ? "PDF" : /\.(xlsx?|csv)$/i.test(name) ? "Excel" : "Picture");

export function Files({ rows, chase }: { rows: Row[]; chase: Chase[] }) {
  const { refs: { today, user }, act } = useLive();
  const [kind, setKind] = useChoice<"all" | "Waybill" | "Photo" | "Certificate" | "Invoice" | "Contract">("type", "all");
  const [find, setFind] = useState("");
  const [busy, setBusy] = useState(false);
  const list = rows.filter((f) => (kind === "all" || f.type === kind) && matches(find, f.name, f.label, f.sub, f.keys));
  const send = user.role !== "Viewer" && user.role !== "Field", can = chase.filter((c) => c.reach), ask = can.filter((c) => !c.asked), target = ask.length ? ask : can;
  const added = (d: string) => (d >= addDays(today, -60) ? dayOrToday(d, today) : dmy(d));
  return <>
    <Top title="Files">{user.role !== "Viewer" && <PopLink m="upload" className="btn primary"><Icon name="upload" size={14} />Upload files</PopLink>}</Top>
    <section className="sec-row"><Find label="Search files by name, waybill, serial number or company" value={find} onChange={setFind} style={{ flex: "1 1 240px" }} /><div className="slide"><Seg label="Type" value={kind} onPick={setKind} items={[["all", "All"], ["Waybill", "Waybills"], ["Photo", "Photos"], ["Certificate", "Certificates"], ["Invoice", "Invoices"], ["Contract", "Contracts"]]} /></div></section>
    {chase.length > 0 && <section className="strip"><I name="alert" tone="dark-yellow" /><p><b>{chase.length === 1 ? "1 certificate needs" : `${chase.length} certificates need`} attention.</b> {chase.slice(0, 3).map((c) => `${c.who}’s ${c.name} ${c.state === "missing" ? "is missing" : c.state === "expired" ? "has expired" : `expires in ${plural(c.days, "day")}`}.`).join(" ")}{chase.length > 3 ? ` And ${chase.length - 3} more.` : ""}</p>
      {send && target.length > 0 && <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await act("file.ask", { ids: target.map((c) => c.id) }, { done: `${plural(target.length, "company", "companies")} asked` }); setBusy(false); }}>{!ask.length ? "Ask again" : target.length === 2 ? "Ask for both" : target.length === 1 ? "Ask for it" : `Ask for all ${target.length}`}</button>}</section>}
    {list.length ? <section className="sec-table"><div className="scroll"><table className="tbl end rows" style={{ "--h": "56px", minWidth: 860 } as never}>
      <thead><tr><th style={{ width: "31%" }}>File</th><th style={{ width: "12%" }}>Type</th><th style={{ width: "22%" }}>Belongs to</th><th style={{ width: "16%" }}>Added by</th><th style={{ width: "11%" }}>Added</th><th className="r" style={{ width: "8%" }}>Expiry</th></tr></thead>
      <tbody>{list.map((f) => { const left = f.expiresOn ? daysBetween(today, f.expiresOn) : null; return (
        <tr key={f.id} className="go-ph"><th className="t"><div style={{ display: "flex", alignItems: "center", gap: 12 }}><I name={f.missing ? "alert" : f.type === "Photo" ? "photo" : f.type === "Invoice" ? "receipt" : "file"} tone={f.missing ? "red" : "blue"} size={16} /><div><b style={{ display: "block" }}><Link href={`/files/${f.id}`} className={`row-link${f.missing ? " quiet" : ""}`}>{f.name}</Link></b><span className="ph">{f.label}</span><div className="s">{f.missing ? "Not uploaded yet" : `${fileKind(f.name, f.type)}, ${fileSize(f.bytes ?? 0)}`}</div></div></div></th>
          <td>{f.type}</td><td><b style={{ display: "block" }}>{f.href ? <Link href={f.href}>{f.label}</Link> : f.label}</b><div className="s">{f.sub}</div></td><td>{f.addedBy ?? <span className="m">Nobody yet</span>}</td><td>{f.addedOn && added(f.addedOn)}</td>
          <td className="r v1">{f.missing ? <Pill tone="red">Missing</Pill> : left === null ? null : left < 0 ? <Pill tone="red">Expired {dm(f.expiresOn!)}</Pill> : left <= 30 ? <Pill tone="yellow">{plural(left, "day")} left</Pill> : <Pill tone="green">{dmy(f.expiresOn!)}</Pill>}</td></tr>); })}</tbody></table></div></section>
      : <Empty icon="folder" title={find ? `Nothing matches "${find}"` : rows.length ? "No files of this type" : "No files yet"}>{!rows.length && user.role !== "Viewer" && <>Keep waybills, photos, certificates, invoices and contracts next to the records they belong to.<div><PopLink m="upload" className="btn primary">Upload files</PopLink></div></>}</Empty>}
  </>;
}
