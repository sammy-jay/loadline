"use client";
import { APP_NAME } from "@/lib/app";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLive } from "../live";
import { closePop, Field, Pick, Suggest } from "../ui";
import { Gone, PopForm, lacks } from "./base";
import { addDays, dMonthYear, parseDate } from "@/lib/dates";
import { firstWord, num, parseNumber, plural } from "@/lib/format";
import { lineOutcome } from "@/lib/outcome";
import type { Reason } from "@/db/schema";

export function Receive({ id }: { id: number }) {
  const { refs, act } = useLive();
  const router = useRouter();
  const b = refs.backloads.find((x) => x.id === id);
  const [off, setOff] = useState<number[]>([]);
  const [by, setBy] = useState(b?.receiver ?? refs.user.name);
  if (!b || b.status !== "sailing") return <Gone what="load" />;
  return (
    <PopForm title={`Receive ${b.number} at ${firstWord(b.to)}`} sub="Untick anything missing or damaged" width={600} submit="Sign and update inventory" stay run={async () => {
      const out = await act<{ joined: number }>("backload.receive", { id, missing: off, receivedBy: by }, { done: `${b.number} received` });
      if (!out.ok) return out;
      router.push(refs.can.inventory || out.result.joined ? `/inventory?received=${id}` : `/backload/${id}`);
    }}>
      <div>{b.lines.map((l) => (
        <label key={l.id} className="tick"><input type="checkbox" checked={!off.includes(l.id)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== l.id) : [...off, l.id])} /><span>{l.unitNo}</span><span>{l.contents}</span><span>{off.includes(l.id) ? <span className="red">Missing or damaged</span> : lineOutcome(l, { from: b.from, to: b.to, stock: refs.stock, rentals: refs.rentals })}</span></label>
      ))}</div>
      <Suggest label="Received by" options={refs.people.map((p) => p.name)} value={by} onChange={(e) => setBy(e.target.value)} />
      {off.length > 0 && <div className="note yellow">{plural(off.length, "unit")} will be marked as missing or damaged. The stock and hires for {off.length === 1 ? "it" : "them"} stay as they are.</div>}
    </PopForm>
  );
}
export function NewManifest() {
  const { refs, act } = useLive();
  const router = useRouter();
  const { sites } = refs;
  const [f, set] = useState({ vessel: "", sailOn: dMonthYear(addDays(refs.today, 7)), fromSiteId: sites.find((s) => s.kind === "field")?.id ?? sites[0]?.id, toSiteId: sites.find((s) => s.kind === "yard")?.id ?? sites[1]?.id ?? 0, waybill: "", receiver: refs.people.find((p) => p.role === "Materials")?.name ?? "" });
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const d = parseDate(f.sailOn);
  return (
    <PopForm title="New manifest" submit="Start packing" stay run={async () => {
      if (sites.length < 2) return "Add a second site in Settings first, so the load has somewhere to go";
      if (!d) return "The sailing date is not a real date";
      const out = await act<{ id: number; number: string }>("backload.create", { ...f, sailOn: d, fromSiteId: +f.fromSiteId, toSiteId: +f.toSiteId }, { done: (r: { number: string }) => `${r.number} started` });
      if (!out.ok) return out;
      router.push(`/backload/${out.result.id}`);
    }}>
      <div className="grid2"><Suggest label="Vessel" options={[...refs.backloads.map((b) => b.vessel)]} value={f.vessel} onChange={on("vessel")} placeholder="MV Tidewell Grace" autoFocus /><Field label="Sails on" value={f.sailOn} onChange={on("sailOn")} /></div>
      <div className="grid2"><Pick label="From" value={f.fromSiteId} onChange={on("fromSiteId")} options={sites.map((s) => [s.id, s.name])} /><Pick label="To" value={f.toSiteId} onChange={on("toSiteId")} options={sites.map((s) => [s.id, s.name])} /></div>
      <div className="grid2"><Field label="Waybill number" value={f.waybill} onChange={on("waybill")} placeholder="Made for you if left blank" /><Suggest label="Who receives it" options={refs.people.map((p) => p.name)} value={f.receiver} onChange={on("receiver")} /></div>
    </PopForm>
  );
}
export function AddUnit({ id }: { id: number }) {
  const { refs, act } = useLive();
  const b = refs.backloads.find((x) => x.id === id);
  const blank = { unitNo: "", contents: "", owner: "", tonnes: "", quantity: "", stockId: "", rentalId: "" };
  const [reason, setReason] = useState<Reason>("Waste");
  const [f, set] = useState(blank);
  if (!b) return <Gone what="manifest" />;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const from = refs.stock.filter((s) => s.siteId === b.fromSiteId && s.onHand > 0);
  const hires = refs.rentals.filter((r) => r.siteId === b.fromSiteId);
  const moves = reason === "Return" || reason === "Repair";
  return (
    <PopForm title="Add unit" sub={`${b.number}, ${b.vessel}`} submit="Add unit" run={async () => {
      const t = parseNumber(f.tonnes), q = f.quantity ? parseNumber(f.quantity) : null;
      if (t === null) return "Weight must be a number";
      if (f.quantity && q === null) return "How many must be a number";
      const bad = lacks([[f.unitNo, "the unit number"], [f.contents, "the contents"], [f.owner, "the owner"]], [[t, "The weight"], [q, "The quantity"]]);
      if (bad) return bad;
      return act("backload.addLine", { id, unitNo: f.unitNo, contents: f.contents, owner: f.owner, kg: Math.round(t * 1000), reason, quantity: moves || reason === "Off-hire" ? q : null, stockId: moves && f.stockId ? +f.stockId : null, rentalId: reason === "Off-hire" && f.rentalId ? +f.rentalId : null }, { done: `${f.unitNo} added`, describe: { title: `Unit ${f.unitNo} added`, sub: `${f.contents}, ${f.tonnes} t`, where: `Backload ${b.number}` } });
    }}>
      <Pick label="Why it goes back" value={reason} onChange={(e) => { setReason(e.target.value as Reason); set({ ...f, stockId: "", rentalId: "" }); }} options={["Waste", "Return", "Repair", "Off-hire"]} />
      {moves && <Pick label="Material" value={f.stockId} onChange={(e) => { const s = from.find((x) => x.id === +e.target.value); set({ ...f, stockId: e.target.value, contents: s ? s.shortName : f.contents, owner: s && reason === "Return" ? `${firstWord(b.from)} stock` : f.owner }); }} options={[["", "Not in the inventory"], ...from.map((s) => [s.id, `${s.name}, ${num(s.onHand)} on hand`] as [number, string])]} />}
      {reason === "Off-hire" && <Pick label="Hire" value={f.rentalId} onChange={(e) => { const r = hires.find((x) => x.id === +e.target.value); set({ ...f, rentalId: e.target.value, contents: r ? r.name.split(",")[0] : f.contents, owner: r ? refs.contractors.find((c) => c.id === r.contractorId)?.name ?? "" : f.owner }); }} options={[["", `Not a hire in ${APP_NAME}`], ...hires.map((r) => [r.id, `${r.name}, ${r.code}`] as [number, string])]} />}
      <div className="grid2"><Field label="Unit number" value={f.unitNo} onChange={on("unitNo")} placeholder="TWU-3141" /><Field label="Weight in tonnes" value={f.tonnes} onChange={on("tonnes")} inputMode="decimal" /></div>
      <Field label="Contents" value={f.contents} onChange={on("contents")} placeholder={reason === "Waste" ? "Drill cuttings skip" : "Shaker screens, 4 off"} />
      <div className="grid2"><Suggest label="Owner" options={[...refs.contractors.map((c) => c.name), `${firstWord(b.from)} stock`]} value={f.owner} onChange={on("owner")} />{(moves || reason === "Off-hire") && <Field label="How many" value={f.quantity} onChange={on("quantity")} inputMode="decimal" />}</div>
    </PopForm>
  );
}
export function Step({ id, to }: { id: number; to: "checked" | "loaded" }) {
  const { refs, act } = useLive();
  const b = refs.backloads.find((x) => x.id === id);
  const [by, setBy] = useState(to === "checked" ? refs.user.name : "Vessel master");
  if (!b) return <Gone what="manifest" />;
  return (
    <PopForm title={to === "checked" ? "Mark as checked" : "Mark as loaded"} sub={`${b.number}, ${plural(b.lines.length, "unit")}`} submit={to === "checked" ? "Mark as checked" : "Mark as loaded"} run={async () => lacks([[by, "who did it"]]) ?? act("backload.step", { id, to, by }, { done: `${b.number} ${to}`, describe: { title: `${b.number} ${to}`, where: "Backload" } })}>
      <Suggest label={to === "checked" ? "Checked by" : "Loaded by"} options={[...refs.people.map((p) => p.name), "Vessel master"]} value={by} onChange={(e) => setBy(e.target.value)} />
      <div className="note">{to === "checked" ? "No more units can be added after this." : "Every unit on the manifest is on deck."}</div>
    </PopForm>
  );
}
export function Sail({ id }: { id: number }) {
  const { refs, act } = useLive();
  const b = refs.backloads.find((x) => x.id === id);
  const [f, set] = useState({ by: refs.user.name, dueTime: "17:30", dueOn: dMonthYear(refs.today), receiver: b?.receiver ?? "" });
  if (!b) return <Gone what="manifest" />;
  const on = (k: keyof typeof f) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const d = parseDate(f.dueOn);
  const out = b.lines.filter((l) => l.fromStockId && l.quantity);
  return (
    <PopForm title="Sign and sail" sub={`${b.number}, ${b.vessel}`} submit="Sign and sail" run={async () => (d ? act("backload.sail", { id, ...f, dueOn: d }, { done: `${b.number} is on its way` }) : "The arrival date is not a real date")}>
      <div className="grid2"><Suggest label="Signed by" options={refs.people.map((p) => p.name)} value={f.by} onChange={on("by")} /><Suggest label="Who receives it" options={refs.people.map((p) => p.name)} value={f.receiver} onChange={on("receiver")} /></div>
      <div className="grid2"><Field label={`Due at ${b.toPort}`} value={f.dueTime} onChange={on("dueTime")} /><Field label="On" value={f.dueOn} onChange={on("dueOn")} /></div>
      <div className="note">{out.length ? `${plural(out.length, "material")} leave${out.length === 1 ? "s" : ""} ${b.from} stock as soon as you sign.` : "Nothing on this load changes your stock yet."}</div>
    </PopForm>
  );
}
export function Dispose({ id }: { id: number }) {
  const { refs, act } = useLive();
  const b = refs.backloads.find((x) => x.id === id), here = b?.lines.filter((l) => l.reason === "Waste" && !l.missing && !l.disposal) ?? [];
  const [f, set] = useState({ on: dMonthYear(refs.today), by: "", paper: "" }), [off, setOff] = useState<number[]>([]);
  if (!b || !here.length) return <Gone what="waste" />;
  const d = parseDate(f.on), lines = here.filter((l) => !off.includes(l.id)).map((l) => l.id);
  return (
    <PopForm title="Record disposal" sub={`Waste from ${b.number}`} submit="Record disposal" run={async () => lacks([[f.by, "who took it away"], [f.paper, "the number on the disposal paper"]]) ?? (d ? act("backload.dispose", { id, lines, on: d, by: f.by, paper: f.paper }, { done: "Disposal recorded" }) : "The day is not a real date")}>
      <div className="list">{here.map((l) => <label key={l.id} className="check"><input type="checkbox" checked={!off.includes(l.id)} onChange={() => setOff(off.includes(l.id) ? off.filter((x) => x !== l.id) : [...off, l.id])} /><span>{l.unitNo}, {l.contents}</span></label>)}</div>
      <div className="grid2"><Suggest label="Taken away by" options={refs.contractors.map((c) => c.name)} value={f.by} onChange={(e) => set({ ...f, by: e.target.value })} /><Field label="On" value={f.on} onChange={(e) => set({ ...f, on: e.target.value })} /></div>
      <Field label="Number on the disposal paper" value={f.paper} onChange={(e) => set({ ...f, paper: e.target.value })} />
    </PopForm>
  );
}
