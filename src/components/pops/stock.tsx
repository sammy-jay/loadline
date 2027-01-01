"use client";
import { useState } from "react";
import { useDraft } from "../draft";
import type { ReadWaybill } from "@/ai/read";
import { ReadPaper } from "../assist";
import { useLive } from "../live";
import { closePop, Field, Pick, Suggest } from "../ui";
import { Gone, PopForm, lacks } from "./base";
import { num, parseNumber } from "@/lib/format";
import { local } from "@/lib/dates";

export function AddStock({ id, to }: { id?: number; to?: number }) {
  const { refs, act, upload, toast } = useLive(), [paper, setPaper] = useState<File | null>(null), [items, setItems] = useState<ReadWaybill["items"]>([]), [at, setAt] = useState(0);
  const { stock, sites, deliveries, people, user } = refs;
  const picked = stock.find((x) => x.id === id);
  const coming = deliveries.find((d) => (to ? d.id === to : d.stockId === id && !!id));
  const first = picked ?? stock.find((x) => x.id === coming?.stockId);
  const [f, set] = useState({
    name: first?.name ?? coming?.longLabel.split(",")[0] ?? "", siteId: first?.siteId ?? coming?.siteId ?? user.siteId ?? sites[0]?.id ?? 0, quantity: coming?.quantity ? String(coming.quantity) : "",
    waybill: coming?.waybill ?? "", serial: first?.serial ?? "", receivedBy: people.find((p) => p.role === "Materials")?.name ?? user.name, unit: coming?.unit ?? "off", minimum: "",
  });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const here = stock.find((x) => x.siteId === +f.siteId && x.name.toLowerCase() === f.name.trim().toLowerCase());
  const q = parseNumber(f.quantity), site = sites.find((s) => s.id === +f.siteId)?.name ?? "";
  const after = here && q ? here.onHand + q : 0;
  const name = here?.shortName ?? f.name.split(",")[0];
  /** Puts one item of a waybill in the form. A material that is already there goes by its own name. */
  const fill = (list: ReadWaybill["items"], n: number, waybill = f.waybill) => {
    const x = list[n], own = x && (stock.find((s) => x.serial && s.serial.toLowerCase() === x.serial.toLowerCase()) ?? stock.find((s) => s.name.toLowerCase() === x.name.toLowerCase()));
    setAt(n); set({ ...f, waybill, ...(x ? { name: own?.name ?? x.name, quantity: x.quantity, serial: x.serial || own?.serial || "", unit: own?.unit ?? x.unit, siteId: own?.siteId ?? f.siteId } : {}) });
  };
  return (
    <PopForm title="Add stock" submit={items.length > 1 ? "Add, then the next one" : "Add stock"} stay run={async () => {
      if (q === null) return "Quantity must be a number";
      const minimum = f.minimum ? parseNumber(f.minimum) : 0;
      if (minimum === null) return "Minimum must be a number";
      const bad = lacks([[f.name, "the material"]], [[q, "The quantity"]]);
      if (bad) return bad;
      const out = await act<{ id: number }>("stock.add", { name: f.name, siteId: +f.siteId, quantity: q, waybill: f.waybill, serial: f.serial, receivedBy: f.receivedBy, unit: here?.unit ?? f.unit, minimum }, {
        done: `${num(q)} ${name.toLowerCase()} added`, describe: { title: `${name} added, ${num(q)}`, sub: f.waybill ? `Waybill ${f.waybill}` : site, where: "Inventory" },
      });
      if (!out.ok) return out;
      if (paper && out.result?.id) { const kept = await upload(paper, { type: "Waybill", entity: "stock", entityId: out.result.id, waybill: f.waybill || null }, { title: paper.name, sub: name, where: "Files" }); if (kept.ok) setPaper(null); else toast(`The stock is saved, but the waybill file is not. ${kept.error ?? ""}`, "bad"); }
      const left = items.filter((_, n) => n !== at);
      if (!left.length) return closePop();
      setItems(left); fill(left, 0);
    }}>
      <ReadPaper kind="waybill" onRead={(r, file) => { setPaper(file); setItems(r.items); fill(r.items, 0, r.number); }} />
      {items.length > 1 && <Pick label={`Item, ${items.length} left on this waybill`} value={at} onChange={(e) => fill(items, +e.target.value)} options={items.map((x, n) => [n, `${x.name}${x.quantity ? `, ${x.quantity} ${x.unit}` : ""}`])} />}
      <div className="grid2">
        <Suggest label="Material" options={stock.map((x) => x.name)} value={f.name} autoFocus={!first} onChange={(e) => {
          const hit = stock.find((x) => x.name === e.target.value && x.siteId === +f.siteId) ?? stock.find((x) => x.name === e.target.value);
          const d = deliveries.find((x) => hit && x.stockId === hit.id);
          set({ ...f, name: e.target.value, ...(hit ? { siteId: hit.siteId, serial: hit.serial, ...(d && !f.waybill ? { waybill: d.waybill ?? "", quantity: f.quantity || String(d.quantity ?? "") } : {}) } : {}) });
        }} />
        <Pick label="Location" value={f.siteId} onChange={on("siteId")} options={sites.map((s) => [s.id, s.name])} /></div>
      <div className="grid2"><Field label="Quantity" value={f.quantity} onChange={on("quantity")} inputMode="decimal" autoFocus={!!first} /><Field label="Waybill number" value={f.waybill} onChange={on("waybill")} /></div>
      <div className="grid2"><Field label="Serial or batch" value={f.serial} onChange={on("serial")} /><Suggest label="Received by" options={people.map((p) => p.name)} value={f.receivedBy} onChange={on("receivedBy")} /></div>
      {!here && f.name.trim() && <div className="grid2"><Suggest label="Counted in" options={["off", "m", "joints", "sacks", "drums", "kg", "L"]} value={f.unit} onChange={on("unit")} /><Field label="Minimum to keep" value={f.minimum} onChange={on("minimum")} inputMode="decimal" placeholder="0" /></div>}
      <div className="note">{here && q ? <>{site} will hold <b className="b">{num(after)}</b>{here.minimum > 0 ? (after >= here.minimum ? `, ${after === here.minimum ? "exactly" : "above"} the minimum of ${num(here.minimum)}` : `, still below the minimum of ${num(here.minimum)}`) : ""}</> : here ? `${site} holds ${num(here.onHand)} now` : f.name.trim() ? `This is new at ${site}. It gets its own record.` : "Pick a material, or type a new one"}</div>
    </PopForm>
  );
}

export function IssueStock({ id }: { id: number }) {
  const { refs, act } = useLive();
  const s = refs.stock.find((x) => x.id === id);
  const others = refs.sites.filter((x) => x.id !== s?.siteId);
  const [f, set] = useState({ quantity: "", goes: "here", to: "", below: "" });
  if (!s) return <Gone what="material" />;
  const q = parseNumber(f.quantity), left = s.onHand - (q ?? 0), site = refs.sites.find((x) => x.id === s.siteId)?.name;
  return (
    <PopForm title="Issue stock" sub={`${s.name}, ${site}`} submit="Issue stock" run={async () => {
      if (q === null) return "Quantity must be a number";
      const to = refs.sites.find((x) => String(x.id) === f.goes);
      const bad = lacks(to ? [] : [[f.to, "who it goes to"]], [[q, "The quantity"]]) ?? (left < 0 && !refs.can.stockFull ? `Only ${num(s.onHand)} ${s.unit} on hand` : left < 0 && !f.below.trim() ? "Say why more goes out than the records show" : null);
      if (bad) return bad;
      return act("stock.issue", { id, quantity: q, toSiteId: to?.id, to: to ? undefined : f.to, below: left < 0 ? f.below : undefined }, { done: `${num(q)} ${s.shortName.toLowerCase()} issued`, describe: { title: `${s.shortName} issued, ${num(q)}`, sub: `To ${to?.name ?? f.to}`, where: `Inventory, ${site}` } });
    }}>
      <div className="grid2"><Field label={`Quantity, ${s.unit}`} value={f.quantity} onChange={(e) => set({ ...f, quantity: e.target.value })} inputMode="decimal" autoFocus />
        <Pick label="Goes to" value={f.goes} onChange={(e) => set({ ...f, goes: e.target.value })} options={[["here", `Used at ${site}`], ...others.map((x) => [x.id, x.name] as [number, string])]} /></div>
      {f.goes === "here" && <Field label="Who takes it" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} placeholder="The crane crew" />}
      {left < 0 && refs.can.stockFull && <Field label="Why more goes out than the records show" value={f.below} onChange={(e) => set({ ...f, below: e.target.value })} placeholder="The last delivery was not counted in yet" />}
      <div className={`note${left < 0 ? " red" : left < s.minimum ? " yellow" : ""}`}>{left < 0 ? `Only ${num(s.onHand)} ${s.unit} on hand` : <>{site} will hold <b className="b">{num(left)}</b>{s.minimum > 0 && left < s.minimum ? `, below the minimum of ${num(s.minimum)}` : ""}</>}</div>
    </PopForm>
  );
}

export function CountStock({ id }: { id: number }) {
  const { refs, act, waiting } = useLive();
  const s = refs.stock.find((x) => x.id === id);
  const [f, set] = useState({ count: "", note: "" }), [seen, setSeen] = useState(s?.onHand);
  if (!s) return <Gone what="material" />;
  const moved = seen !== s.onHand ? `${s.changedBy ?? "Someone"} changed this from ${num(seen ?? 0)} to ${num(s.onHand)} ${s.unit} while you had it open.` : null;
  const own = waiting.findLast((w) => w.action === "stock.count" && (w.payload as { id: number }).id === id);
  const shown = own ? (own.payload as { count: number }).count : s.onHand;
  const q = parseNumber(f.count), site = refs.sites.find((x) => x.id === s.siteId)?.name;
  const task = refs.tasks.find((t) => t.stockId === id);
  return (
    <PopForm title="Count stock" sub={`${s.name}, ${site}`} submit="Save count" run={async () => {
      if (q === null) return "The count must be a number";
      if (moved) { setSeen(s.onHand); return `${moved} Save again if your count is the newer one.`; }
      return act("stock.count", { id, count: q, was: s.onHand, note: f.note }, { done: "Count saved", describe: { title: `${s.shortName} counted, ${num(q)} ${s.unit}`, sub: `Was ${num(s.onHand)} ${s.unit}`, where: `Inventory, ${site}` } });
    }}>
      {task && <div className="note yellow">A new count was asked for. {task.assignee} was asked to do it.</div>}
      <Field label={`Counted, ${s.unit}`} value={f.count} onChange={(e) => set({ ...f, count: e.target.value })} inputMode="decimal" autoFocus />
      <Field label="Note" value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} placeholder="Optional, such as Counted by hand on the main deck" />
      <div className="note">{q === null || q === shown ? `The records say ${num(shown)} ${s.unit}` : <>{num(Math.abs(q - shown))} {s.unit} {q > shown ? "more" : "less"} than the records</>}</div>
    </PopForm>
  );
}

export function EditStock({ id }: { id: number }) {
  const { refs, act } = useLive();
  const s = refs.stock.find((x) => x.id === id);
  const { f, seen, on } = useDraft({ name: s?.name ?? "", serial: s?.serial ?? "", unit: s?.unit ?? "", minimum: String(s?.minimum ?? 0) });
  if (!s) return <Gone what="material" />;
  return (
    <PopForm title="Change details" sub={refs.sites.find((x) => x.id === s.siteId)?.name} submit="Save changes" run={async () => {
      const minimum = parseNumber(f.minimum);
      return minimum === null ? "The minimum must be a number" : act("stock.edit", { id, ...f, minimum }, { was: { ...seen, minimum: Number(seen.minimum) } });
    }}>
      <Field label="Material" value={f.name} onChange={on("name")} autoFocus />
      <Field label="Serial or batch" value={f.serial} onChange={on("serial")} />
      <div className="grid2"><Suggest label="Counted in" options={["off", "m", "joints", "sacks", "drums", "kg", "L"]} value={f.unit} onChange={on("unit")} /><Field label="Minimum to keep" value={f.minimum} onChange={on("minimum")} inputMode="decimal" /></div>
    </PopForm>
  );
}

export function BackFromRepair({ id }: { id: number }) {
  const { refs, act } = useLive();
  const s = refs.stock.find((x) => x.id === id);
  const [q, setQ] = useState(String(s?.atRepair ?? ""));
  if (!s) return <Gone what="material" />;
  return (
    <PopForm title="Back from repair" sub={s.name} submit="Put back in stock" run={async () => {
      const n = parseNumber(q);
      return n === null ? "Quantity must be a number" : act("stock.repaired", { id, quantity: n }, { done: `${num(n)} back in stock`, describe: { title: `${s.shortName} back from repair, ${num(n)}`, where: "Inventory" } });
    }}>
      <Field label="Quantity" value={q} onChange={(e) => setQ(e.target.value)} inputMode="decimal" autoFocus />
      <div className="note">{num(s.atRepair)} at repair now</div>
    </PopForm>
  );
}

export function SyncConflict({ id }: { id: string }) {
  const { refs, act, waiting, settle } = useLive();
  const w = waiting.find((x) => x.id === id);
  const [keep, setKeep] = useState<"mine" | "theirs" | "recount">("recount");
  const [note, setNote] = useState("");
  const c = w?.conflict;
  if (!w || c?.kind !== "count") return <Gone what="decision" />;
  const mine = (w.payload as { note?: string }).note;
  const at = (x: string) => { const l = local(x); return l.date === refs.today ? `Today, ${l.time}` : `${l.date}, ${l.time}`; };
  const Row = ({ k, who, when, what, value }: { k: typeof keep; who: string; when: string; what: string; value: string }) => (
    <label className="choice"><input type="radio" name="keep" checked={keep === k} onChange={() => setKeep(k)} />
      <span className="grow"><span className="b" style={{ display: "block" }}>{who}</span><span className="s" style={{ display: "block" }}>{when}</span><span style={{ display: "block", marginTop: 4 }}>{what}</span></span>
      <span className="b nowrap" style={{ fontSize: 16 }}>{value}</span></label>
  );
  return (
    <PopForm title="Two people changed this stock" sub={`${c.name}, at ${c.site}. It was ${num(c.was)} ${c.unit} before either change.`} submit="Save decision" cancel="Decide later" stay run={async () => {
      const out = await act("stock.settle", { id: c.stockId, keep, count: c.mine, by: w.by, note });
      if (!out.ok) return out;
      await settle(id); closePop();
    }}>
      <div style={{ display: "grid", gap: 12 }}>
        {Row({ k: "mine", who: `${w.by}, offline`, when: at(w.madeAt), what: mine || "Counted by hand", value: `${num(c.mine)} ${c.unit}` })}
        {Row({ k: "theirs", who: `${c.theirs.by}, online`, when: c.theirs.at ? at(c.theirs.at) : "", what: c.theirs.note, value: `${num(c.theirs.value)} ${c.unit}` })}
        {Row({ k: "recount", who: "Ask for a new count", when: `Sends a task to ${w.by}`, what: `Stock stays at ${num(c.theirs.value)} ${c.unit} until it is done`, value: "Recount" })}
      </div>
      <label className="field" style={{ gap: 6, fontWeight: 600 }}>Note for the activity log<input type="text" className="input" placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} /></label>
    </PopForm>
  );
}
