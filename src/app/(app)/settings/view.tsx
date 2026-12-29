"use client";
import { useState, type ReactNode } from "react";
import type { Currency } from "@/db/schema";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Field, Pick, PopLink } from "@/components/ui";
import { money, num, parseNumber } from "@/lib/format";

const Part = ({ title, about, children }: { title: string; about: string; children: ReactNode }) => <section className="set"><div><h2>{title}</h2><p className="s">{about}</p></div><div>{children}</div></section>;
type Co = { name: string; field: string; fxRate: string; agoMinimum: string; warnDays: string };
export function Settings({ co, changed, edit, seeMoney, use }: { co: Co; changed: string | null; edit: "all" | "rate" | "none"; seeMoney: boolean; use: { currency: Currency; rentals: number; contractors: number; owed: number }[] }) {
  const { refs, act } = useLive();
  const [f, set] = useState(co), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const on = (k: keyof Co) => (e: { target: { value: string } }) => set({ ...f, [k]: e.target.value });
  const fixed = edit !== "all", rateFixed = edit === "none";
  const save = async () => {
    const fxRate = parseNumber(f.fxRate), agoMinimum = parseNumber(f.agoMinimum);
    if (fxRate === null) return setError("The exchange rate must be a number, such as 1500");
    if (agoMinimum === null) return setError("The AGO minimum must be a number, such as 40000");
    setBusy(true); setError("");
    const out = await act("settings.save", { name: f.name, field: f.field, fxRate, agoMinimum, warnDays: +f.warnDays }, { done: ((r: { changed: boolean }) => (r.changed ? "Settings saved" : "Nothing had changed")) as never });
    setBusy(false);
    if (!out.ok) setError(out.error);
  };
  const days = [["3", "3 days"], ["7", "7 days"], ["1", "1 day"], ["14", "14 days"]] as [string, string][];
  return <form onSubmit={(e) => { e.preventDefault(); void save(); }} style={{ display: "contents" }}>
    <Top title="Settings" sub={rateFixed ? "Only a super admin or manager can change these" : edit === "rate" ? "You can change the exchange rate" : undefined}>{!rateFixed && <button className="btn primary" disabled={busy}>Save changes</button>}</Top>
    {error && <section className="strip" role="alert" style={{ borderColor: "#f3cdc8", background: "#fdeeec" }}><p className="error">{error}</p></section>}
    <Part title="Company" about="Shown on reports and emails"><div className="grid2"><Field label="Company name" value={f.name} onChange={on("name")} readOnly={fixed} /><Field label="Field or asset" value={f.field} onChange={on("field")} readOnly={fixed} /></div></Part>
    <Part title="Currencies" about="Records stay in the currency they were billed in"><div className="scroll"><table className="tbl end fits" style={{ "--h": "36px" } as never}>
      <thead><tr><th style={{ width: "34%" }}>Currency</th><th className="r" style={{ width: "18%" }}>Rentals</th><th className="r" style={{ width: "20%" }}>Contractors</th><th className="r" style={{ width: "28%" }}>{seeMoney ? "Owed now" : ""}</th></tr></thead>
      <tbody>{use.map((u) => <tr key={u.currency}><th><b>{u.currency === "USD" ? "US dollar" : "Nigerian naira"}</b></th><td className="r">{u.rentals}</td><td className="r">{u.contractors}</td><td className="r">{seeMoney && <b>{money(u.owed, u.currency)}</b>}</td></tr>)}</tbody>
    </table></div></Part>
    <Part title="Exchange rate" about="Used only for combined totals"><div style={{ maxWidth: 200 }}><Field label="Naira to one dollar" value={f.fxRate} onChange={on("fxRate")} inputMode="decimal" readOnly={rateFixed} /></div>{changed && <p className="s" style={{ marginTop: 8 }}>{changed}</p>}</Part>
    <Part title="Minimums and warnings" about="When Loadline should alert you"><div className="grid2"><Field label="AGO minimum, litres" value={f.agoMinimum} onChange={on("agoMinimum")} inputMode="decimal" readOnly={fixed} /><Pick label="Warn before off-hire" value={f.warnDays} onChange={on("warnDays")} disabled={fixed} options={days.some(([d]) => d === f.warnDays) ? days : [...days, [f.warnDays, `${f.warnDays} days`]]} /></div></Part>
    <Part title="Sites and tanks" about="Where you keep stock and burn AGO"><div className="scroll"><table className="tbl end fits" style={{ "--h": "36px" } as never}>
      <thead><tr><th style={{ width: "34%" }}>Site</th><th style={{ width: "24%" }}>What it is</th><th style={{ width: "42%" }}>AGO tanks</th></tr></thead>
      <tbody>{refs.sites.map((s) => { const own = refs.tanks.filter((x) => x.siteId === s.id); return <tr key={s.id}><th><b>{s.name}</b></th><td>{s.kind === "yard" ? "Yard on shore" : "Field site"}</td><td>{own.length ? own.map((x) => `${x.name}, ${num(x.capacity)} L`).join("; ") : <span className="m">None</span>}</td></tr>; })}</tbody>
    </table></div>{edit === "all" && <div className="acts">{refs.can.people && <PopLink m="add-site" className="btn">Add a site</PopLink>}<PopLink m="add-tank" className="btn">Add a tank</PopLink></div>}</Part>
  </form>;
}
