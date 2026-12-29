"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Paper } from "@/data/paper";
import { useLive } from "@/components/live";
import { RigArt, Signature, YardArt } from "@/components/scenes";
import { Top } from "@/components/top";
import { Field, Head, KV, LinkBtn, PopLink } from "@/components/ui";
import { dMonth, dMonthYear, parseDate, weekday } from "@/lib/dates";
import { fileSize, parseNumber } from "@/lib/format";

type F = { id: number; name: string; type: string; bytes: number | null; mime: string | null; kept: boolean; missing: boolean; addedBy: string | null; addedOn: string | null; expiresOn: string | null; visibility: string; versions: number; asked: boolean; label: string; sub: string; entity: string | null; entityId: number | null; href: string | null; details: { waybill: string; supplier: string; sent: number | null; sentLabel: string | null } };

export function FileView({ f, paper, gap, contact }: { f: F; paper: Paper | null; gap: { title: string; text: string } | null; contact: string | null }) {
  const { refs: { user }, act } = useLive();
  const router = useRouter();
  const [v, set] = useState({ waybill: f.details.waybill, supplier: f.details.supplier, sent: f.details.sent === null ? "" : String(f.details.sent), expires: f.expiresOn ? dMonthYear(f.expiresOn) : "" });
  const [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const edit = user.role !== "Viewer", photo = f.type === "Photo";
  const on = (k: keyof typeof v) => (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value });
  const to = `${f.entity}:${f.entityId}`, src = `/api/files/${f.id}`;
  const save = async () => {
    const sent = v.sent ? parseNumber(v.sent) : null, expiresOn = v.expires ? parseDate(v.expires) : null;
    if (v.sent && sent === null) return setError("The amount sent must be a number");
    if (v.expires && !expiresOn) return setError("The expiry date is not a real date");
    setBusy(true); setError("");
    const out = await act("file.save", { id: f.id, waybill: v.waybill, supplier: v.supplier, sent, expiresOn }, { done: "Details saved" });
    setBusy(false); if (!out.ok) setError(out.error);
  };
  return <>
    <Top title={f.name} sub={f.missing ? "Not uploaded yet" : `${f.type}, ${fileSize(f.bytes ?? 0)}, added by ${f.addedBy}${f.addedOn ? ` on ${weekday(f.addedOn)} ${dMonth(f.addedOn)}` : ""}`}>
      <LinkBtn href="/files">All files</LinkBtn>{f.missing ? edit && <PopLink m="upload" to={to} id={f.id} className="btn primary">Upload it</PopLink> : (f.kept || paper) && <a className="btn primary" href={`${src}?download=1`}>Download</a>}
    </Top>
    <div className="split">
      <div className="main"><section className="desk">
        {f.missing ? <div className="sheet" style={{ maxWidth: 420, textAlign: "center", gap: 8 }}><b className="b">{f.name} has not been uploaded</b><p className="m">{f.sub} still has to send it{f.asked ? ". They have been asked" : ""}.</p></div>
          : f.kept ? (f.mime?.startsWith("image/") ? <img src={src} alt={`${f.name}, ${f.label}`} className="shot" /> : f.mime === "application/pdf" ? <iframe src={src} title={f.name} className="pdf" /> : <div className="sheet" style={{ maxWidth: 420, textAlign: "center", gap: 8 }}><b className="b">Excel files open on your computer</b><p className="m">Download it to see what is inside.</p></div>)
          : paper ? <Sheet p={paper} /> : <SamplePhoto label={f.label} tank={f.entity === "ago"} />}
      </section></div>
      <aside className="aside wide-pad" style={{ "--w": "300px" } as never}>
        {!f.missing && !photo && <section>
          <Head title={f.kept ? "What the file says" : "Read from the file"} /><p className="m">{f.kept ? "Fill these in so people can find it." : "Check these before you save them."}</p>
          <div style={{ display: "grid", gap: 12, margin: "14px 0" }}>
            {(f.type === "Waybill" || f.details.waybill) && <Field label="Waybill number" value={v.waybill} onChange={on("waybill")} readOnly={!edit} />}
            <Field label="Supplier" value={v.supplier} onChange={on("supplier")} readOnly={!edit} />
            {f.type === "Waybill" && f.entity === "stock" && <Field label={f.details.sentLabel ?? "Amount sent"} value={v.sent} onChange={on("sent")} inputMode="decimal" readOnly={!edit} />}
            {f.type === "Certificate" && <Field label="Valid until" value={v.expires} onChange={on("expires")} placeholder="14 January 2027" readOnly={!edit} />}
          </div>
          {error && <p className="error" role="alert" style={{ marginBottom: 10 }}>{error}</p>}
          {edit && <button className="btn primary" disabled={busy} onClick={save}>Save details</button>}
        </section>}
        {gap && <section className="warn"><div className="b">{gap.title}</div><p style={{ margin: "4px 0 12px" }}>{gap.text}</p><LinkBtn href={f.href ?? "/inventory"}>Open stock</LinkBtn></section>}
        <section>
          <Head title="About this file" />
          <div style={{ marginTop: 8 }}><KV k="Belongs to">{f.href ? <Link href={f.href}>{f.label}</Link> : f.label}</KV><KV k="Who can see it">{f.visibility === "money" ? "Managers and finance" : "Everyone with access"}</KV><KV k="Versions">{f.missing ? 0 : f.versions}</KV><KV k="History"><Link href={`/activity?q=${encodeURIComponent(f.name)}`}>Activity log</Link></KV></div>
          {edit && <div className="acts">
            {f.missing ? user.role !== "Field" && contact && <button className="btn" disabled={busy} onClick={async () => { setBusy(true); await act("file.ask", { ids: [f.id] }, { done: `${contact} was asked for it` }); setBusy(false); }}>{f.asked ? "Ask again" : `Ask ${contact} for it`}</button>
              : <><PopLink m="upload" to={to} id={f.id} className="btn">Replace</PopLink><button className="btn" disabled={busy} onClick={async () => { setBusy(true); const out = await act("file.remove", { id: f.id }, { done: `${f.name} removed. It can be put back from the activity log.` }); setBusy(false); if (out.ok) router.push("/files"); else setError(out.error); }}>Remove</button></>}
          </div>}
          {photo && error && <p className="error" role="alert">{error}</p>}
        </section>
      </aside>
    </div>
  </>;
}

function Sheet({ p }: { p: Paper }) {
  return (
    <div className="sheet">
      <div className="sheet-top"><div><div className="b" style={{ fontSize: 14 }}>{p.from}</div><div style={{ fontSize: 11 }}>{p.place}</div></div><div style={{ textAlign: "right" }}><div className="b" style={{ fontSize: 14 }}>{p.kind}</div><div className="b">{p.number}</div></div></div>
      <div className="sheet-fields">{p.fields.map(([k, v]) => <div key={k}><div className="s">{k}</div><div className="b">{v}</div></div>)}</div>
      {p.rows.length > 0 && <table className="tbl end" style={{ "--h": "56px" } as never}><thead><tr><th style={{ width: "60%" }}>{p.head[0]}</th><th style={{ width: "16%" }}>{p.head[1]}</th><th className="r" style={{ width: "24%" }}>{p.head[2]}</th></tr></thead>
        <tbody>{p.rows.map((r, n) => <tr key={n}><th>{r.a}</th><td>{r.b}</td><td className="r">{r.flag ? <span style={{ padding: "2px 6px", background: "#fdf4dc", fontWeight: 600 }}>{r.c}</span> : r.c}</td></tr>)}</tbody></table>}
      {p.signed && <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 20 }}><div><Signature name={p.signed.by} /><div style={{ borderTop: "1px solid var(--ink)", paddingTop: 4, fontSize: 11 }}>{p.signed.note}</div></div></div>}
    </div>
  );
}
/** Stands in for the photos of the sample company, which were never taken. */
const SamplePhoto = ({ label, tank }: { label: string; tank: boolean }) => (
  <figure className="sheet" style={{ gap: 10 }}><div style={{ height: 300, display: "flex", alignItems: "flex-end", justifyContent: "center", gap: 60, background: "linear-gradient(#f6fbfe,#dff0fb)", border: "1px solid var(--line)", overflow: "hidden" }}>{tank ? <RigArt width={230} /> : <YardArt width={280} />}</div><figcaption className="m">Drawing in place of a photo. {label} belongs to the sample company.</figcaption></figure>
);
