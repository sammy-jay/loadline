"use client";
import { APP_NAME } from "@/lib/app";
import { useRef, useState, type ReactNode } from "react";
import type { ViewData } from "@/data/views";
import { useDraft, useUnsaved } from "@/components/draft";
import { useLive } from "@/components/live";
import { Top } from "@/components/top";
import { Field, Pick, PopLink } from "@/components/ui";
import { money, num, parseNumber, plural } from "@/lib/format";
import { words } from "@/lib/sides";
import { SecondStep } from "@/components/second";
import { EmailChoices, Mailbox } from "./emails";
import { Assistant, Leave, WorksForm } from "./works";

const Part = ({ title, about, children }: { title: string; about: string; children: ReactNode }) => <section className="set"><div><h2>{title}</h2><p className="s">{about}</p></div><div>{children}</div></section>;
type Co = ViewData<"settings">["co"];
export function Settings({ co, changed, edit, seeMoney, use, emails, connected, post, works, closing, second, ai }: ViewData<"settings">) {
  const { refs, act, refresh } = useLive(), w = words(refs.side), ours = refs.sides.includes("in");
  const { f, seen, on, set, drop, dirty } = useDraft(co), [error, setError] = useState(""), [state, setState] = useState<"" | "saving" | "saved">(""), line = useRef(Promise.resolve());
  const fixed = edit !== "all", rateFixed = edit === "none";
  useUnsaved(dirty);
  const read = (x: Co) => ({ name: x.name.trim(), field: x.field.trim(), fxRate: parseNumber(x.fxRate), agoMinimum: parseNumber(x.agoMinimum), warnDays: +x.warnDays });
  /** Saves as soon as someone leaves a field. Two in a row go out in order. */
  const save = (mine: Co = f, was: Co = seen) => {
    const to = read(mine);
    if (JSON.stringify(to) === JSON.stringify(read(was))) return drop(mine);
    if (to.fxRate === null) return setError("The exchange rate must be a number, such as 1500");
    if (to.agoMinimum === null) return setError("The AGO minimum must be a number, such as 40000");
    setError(""); setState("saving");
    line.current = line.current.then(async () => {
      const out = await act("settings.save", to, { quiet: true, was: read(was) });
      if (!out.ok) { setState(""); return setError(out.error); }
      await out.fresh; drop(mine); setState("saved");
    });
  };
  const days = [["3", "3 days"], ["7", "7 days"], ["1", "1 day"], ["14", "14 days"]] as [string, string][];
  return <>
    <Top title="Settings" sub={state === "saving" ? "Saving" : state === "saved" && !dirty ? "Saved" : rateFixed ? "Only a super admin or manager can change the company" : edit === "rate" ? "You can change the exchange rate" : "Changes save by themselves"} />
    {error && <section className="strip" role="alert" style={{ borderColor: "#f3cdc8", background: "#fdeeec" }}><p className="error">{error}</p></section>}
    <div onBlur={(e) => { if ((e.target as HTMLElement).tagName === "INPUT") save(); }} onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") (e.target as HTMLElement).blur(); }}>
    <Part title="Company" about="Shown on reports and emails"><div className="grid2"><Field label="Company name" value={f.name} onChange={on("name")} readOnly={fixed} /><Field label="Field or asset" value={f.field} onChange={on("field")} readOnly={fixed} /></div></Part>
    <Part title="Currencies" about="Records stay in the currency they were billed in"><div className="scroll"><table className="tbl end fits rows flush" style={{ "--h": "36px" } as never}>
      <thead><tr><th style={{ width: "34%" }}>Currency</th><th className="r" style={{ width: "18%" }}>On hire</th><th className="r" style={{ width: "20%" }}>{w.parties}</th><th className="r" style={{ width: "28%" }}>{seeMoney ? "Owed now" : ""}</th></tr></thead>
      <tbody>{use.map((u) => <tr key={u.currency}><th className="t"><b>{u.currency === "USD" ? "US dollar" : "Nigerian naira"}</b><span className="ph">{u.rentals} on hire, {plural(u.contractors, w.party.toLowerCase())}</span></th><td className="r">{u.rentals}</td><td className="r">{u.contractors}</td><td className="r v1">{seeMoney && <><b>{money(u.owed, u.currency)}</b><span className="pi m"> owed</span></>}</td></tr>)}</tbody>
    </table></div></Part>
    <Part title="Exchange rate" about="Used only for combined totals"><div style={{ maxWidth: 200 }}><Field label="Naira to one dollar" value={f.fxRate} onChange={on("fxRate")} inputMode="decimal" readOnly={rateFixed} /></div>{changed && <p className="s" style={{ marginTop: 8 }}>{changed}</p>}</Part>
    <Part title="Minimums and warnings" about={`When ${APP_NAME} should alert you`}><div className="grid2">{ours && <Field label="AGO minimum, litres" value={f.agoMinimum} onChange={on("agoMinimum")} inputMode="decimal" readOnly={fixed} />}<Pick label="Warn before off-hire" value={f.warnDays} onChange={(e) => { set({ warnDays: e.target.value }); save({ ...f, warnDays: e.target.value }); }} disabled={fixed} options={days.some(([d]) => d === f.warnDays) ? days : [...days, [f.warnDays, `${f.warnDays} days`]]} /></div></Part>
    </div>
    <Part title={ours ? "Sites and tanks" : "Bases"} about={ours ? "Where you keep stock and burn AGO" : "Where your equipment is kept"}><div className="scroll"><table className="tbl end fits rows flush" style={{ "--h": "36px" } as never}>
      <thead><tr><th style={{ width: "34%" }}>Site</th><th style={{ width: "24%" }}>What it is</th><th style={{ width: "42%" }}>AGO tanks</th></tr></thead>
      <tbody>{refs.sites.map((s) => { const own = refs.tanks.filter((x) => x.siteId === s.id); return <tr key={s.id}><th className="t"><b>{s.name}</b><span className="ph">{own.length ? own.map((x) => `${x.name}, ${num(x.capacity)} L`).join("; ") : "No AGO tanks"}</span></th><td className="v1 s">{s.kind === "yard" ? "Yard on shore" : "Field site"}</td><td>{own.length ? own.map((x) => `${x.name}, ${num(x.capacity)} L`).join("; ") : <span className="m">None</span>}</td></tr>; })}</tbody>
    </table></div>{edit === "all" && <div className="acts">{refs.can.people && <PopLink m="add-site" className="btn">Add a site</PopLink>}{ours && <PopLink m="add-tank" className="btn">Add a tank</PopLink>}</div>}</Part>
    {works && <Part title="How you work" about="Decides the menu, how days are counted and what stands on invoices"><WorksForm works={works} /></Part>}
    <Part title="Second sign-in step" about="Only for you. We advise it for every super admin"><SecondStep key={String(second)} on={second} onChange={() => void refresh()} /></Part>
    <Part title="Emails you get" about="Only for you. Everyone picks their own"><EmailChoices emails={emails} connected={connected} /></Part>
    {post && <Part title="Mailbox" about="Alerts, reports, reminders and invites go out from here"><Mailbox post={post} /></Part>}
    {ai && <Part title="Assistant" about="Off until you turn it on"><Assistant ai={ai} /></Part>}
    {works && <Part title="Your data" about="It is yours, whatever you decide"><Leave closing={closing} /></Part>}
  </>;
}
