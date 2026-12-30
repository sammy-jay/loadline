"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useDraft, useUnsaved } from "@/components/draft";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Field, Head, KV, LinkBtn, PopLink } from "@/components/ui";
import { dMonth, dMonthYear, parseDate, weekday } from "@/lib/dates";
import { fileSize, parseNumber } from "@/lib/format";

type F = { id: number; name: string; type: string; bytes: number | null; mime: string | null; kept: boolean; missing: boolean; addedBy: string | null; addedOn: string | null; expiresOn: string | null; visibility: string; versions: number; asked: boolean; label: string; sub: string; entity: string | null; entityId: number | null; href: string | null; details: { waybill: string; supplier: string; sent: number | null }; from: string };

export function FileView({ f, gap, contact }: { f: F; gap: { title: string; text: string } | null; contact: string | null }) {
  const { refs: { user }, act } = useLive();
  const router = useRouter();
  const { f: v, seen, on, drop, dirty } = useDraft({ waybill: f.details.waybill, supplier: f.details.supplier, sent: f.details.sent === null ? "" : String(f.details.sent), expires: f.expiresOn ? dMonthYear(f.expiresOn) : "" });
  const [error, setError] = useState(""), [busy, setBusy] = useState(false), [kept, setKept] = useState<"" | "saving" | "saved">(""), line = useRef(Promise.resolve());
  const edit = user.role !== "Viewer", photo = f.type === "Photo";
  useUnsaved(dirty);
  const to = `${f.entity}:${f.entityId}`, src = `/api/files/${f.id}`;
  const read = (x: typeof v) => ({ waybill: x.waybill.trim() || null, supplier: x.supplier.trim() || null, sent: x.sent ? parseNumber(x.sent) : null, expiresOn: x.expires ? parseDate(x.expires) : null });
  /** Saves as soon as someone leaves a field. */
  const save = () => {
    if (!dirty) return;
    const { sent, expiresOn, waybill, supplier } = read(v), was = read(seen), mine = v;
    if (v.sent && sent === null) return setError("The amount sent must be a number");
    if (v.expires && !expiresOn) return setError("The expiry date is not a real date");
    setKept("saving"); setError("");
    line.current = line.current.then(async () => {
      const out = await act("file.save", { id: f.id, waybill: waybill ?? "", supplier: supplier ?? "", sent, expiresOn }, { quiet: true, was });
      if (!out.ok) { setKept(""); return setError(out.error); }
      await out.fresh; drop(mine); setKept("saved");
    });
  };
  return <>
    <Top title={f.name} crumb={["Files", "/files"]} sub={f.missing ? "Not uploaded yet" : `${f.type}, ${fileSize(f.bytes ?? 0)}, added by ${f.addedBy}${f.addedOn ? ` on ${weekday(f.addedOn)} ${dMonth(f.addedOn)}` : ""}`}>
      {f.missing ? edit && <PopLink m="upload" to={to} id={f.id} className="btn primary">Upload it</PopLink> : f.kept && <a className="btn primary" href={`${src}?download=1`}>Download</a>}
    </Top>
    <div className="split">
      <div className="main"><section className="desk">
        {f.missing ? <div className="sheet" style={{ maxWidth: 420, textAlign: "center", gap: 8 }}><b className="b">{f.name} has not been uploaded</b><p className="m">{f.sub} still has to send it{f.asked ? ". They have been asked" : ""}.</p></div>
          : f.kept ? (f.mime?.startsWith("image/") ? <img src={src} alt={`${f.name}, ${f.label}`} className="shot" /> : f.mime === "application/pdf" ? <iframe src={src} title={f.name} className="pdf" /> : <div className="sheet" style={{ maxWidth: 420, textAlign: "center", gap: 8 }}><b className="b">Excel files open on your computer</b><p className="m">Download it to see what is inside.</p></div>)
          : <div className="sheet" style={{ maxWidth: 420, textAlign: "center", gap: 8 }}><b className="b">This file is not in storage</b><p className="m">Its details are here, but the file itself was never uploaded.</p></div>}
      </section></div>
      <aside className="aside wide-pad" style={{ "--w": "300px" } as never}>
        {!f.missing && !photo && <section>
          <Head title="What the file says"><span className="s" role="status">{kept === "saving" ? "Saving" : kept === "saved" && !dirty ? "Saved" : ""}</span></Head><p className="m">Fill these in so people can find it. Each one is saved when you leave it.</p>
          <div style={{ display: "grid", gap: 12, marginTop: 14 }} onBlur={save}>
            {(f.type === "Waybill" || f.details.waybill) && <Field label="Waybill number" value={v.waybill} onChange={on("waybill")} readOnly={!edit} />}
            <Field label="Supplier" value={v.supplier} onChange={on("supplier")} placeholder={f.from || undefined} readOnly={!edit} />
            {f.type === "Waybill" && f.entity === "stock" && <Field label="Amount sent" value={v.sent} onChange={on("sent")} inputMode="decimal" readOnly={!edit} />}
            {f.type === "Certificate" && <Field label="Valid until" value={v.expires} onChange={on("expires")} placeholder="14 January 2027" readOnly={!edit} />}
          </div>
          {error && <p className="error" role="alert" style={{ marginTop: 10 }}>{error}</p>}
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
