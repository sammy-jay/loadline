"use client";
import { useState, type ReactNode } from "react";
import { useLive, useRefs } from "@/components/live";
import { APP_NAME } from "@/lib/app";
import { Icon } from "@/components/icons";
import { LinkBtn, PopLink } from "@/components/ui";

type Step = { key: string; done: boolean; title: string; say: string; act: (look: string) => ReactNode };

/** What a new company still has to add. Each step ticks itself off when the records are there. */
export function useSteps(): Step[] {
  const { can, side, pages, sites, stock, rentals, contractors, tanks, people, equipment, invoices } = useRefs();
  const first = sites[0]?.name ?? "Your first site";
  const pop = (m: string, text: string) => function Act(look: string) { return <PopLink m={m} className={look}>{text}</PopLink>; };
  const link = (href: string, text: string) => function Act(look: string) { return <LinkBtn href={href} className={look.replace("btn", "").trim()}>{text}</LinkBtn>; };
  if (side === "out") {
    const own: (Step | false)[] = [
      can.money && { key: "clients", done: contractors.length > 0, title: "Add your clients", say: "The companies that hire from you.", act: pop("add-contractor", "Add client") },
      can.rentals && pages.includes("equipment") && { key: "equipment", done: equipment.length > 0, title: "Add your equipment", say: "With day rates and certificate dates, you can see what is out and what is free.", act: pop("equipment", "Add equipment") },
      can.rentals && { key: "rentals", done: rentals.length > 0, title: "Add what is out on hire", say: "Every day since the start is counted, so you see what is not billed yet.", act: pop("add-rental", "Add hire") },
      can.moneyFull && { key: "bill", done: invoices.length > 0, title: "Make your first invoice", say: "It is filled in from the days on hire. You check it before it goes out.", act: pop("bill", "New invoice") },
      can.people && { key: "team", done: people.length > 1, title: "Invite your team", say: "Pick a role for each person. They see what their job needs.", act: pop("invite", "Invite someone") },
    ];
    return own.filter((x): x is Step => !!x);
  }
  const all: (Step | false)[] = [
    can.people && { key: "site", done: sites.length > 1, title: "Add your other sites", say: `${first} is here already. Add the shore base or yard, so loads have somewhere to go.`, act: pop("add-site", "Add a site") },
    can.inventory && pages.includes("inventory") && { key: "stock", done: stock.length > 0, title: "Bring in your stock", say: "Use the Excel sheet you keep today. You can undo the import.", act: link("/import?kind=inventory", "Import stock") },
    can.money && { key: "contractors", done: contractors.length > 0, title: "Add your contractors", say: "The companies you hire from and pay.", act: pop("add-contractor", "Add contractor") },
    can.rentals && { key: "rentals", done: rentals.length > 0, title: "Add what is on hire", say: "With off-hire dates in, you can see what ends soon and what has run over.", act: pop("add-rental", "Add hire") },
    can.ago && pages.includes("ago") && { key: "ago", done: tanks.length > 0, title: "Add your AGO tanks", say: "Then write down what each service used at the end of every day.", act: pop("add-tank", "Add a tank") },
    can.people && { key: "team", done: people.length > 1, title: "Invite your team", say: "Pick a role for each person. They see what their job needs.", act: pop("invite", "Invite someone") },
  ];
  return all.filter((x): x is Step => !!x);
}

/** Shown while there is nothing here at all: invented records to look around with, taken out again in one go. */
function TrySample() {
  const { act, toast } = useLive(), [busy, setBusy] = useState(false);
  return <p className="m try-sample">Want to look around first? <button className="link" disabled={busy} onClick={async () => { setBusy(true); const out = await act("sample.add", {}, { done: "Sample data added. Remove it at the top of any page." }); if (!out.ok) { setBusy(false); toast(out.error, "bad"); } }}>{busy ? "Filling in" : "Fill it with sample data"}</button></p>;
}
export function Start({ steps, onHide }: { steps: Step[]; onHide?: () => void }) {
  const { can, side, sample } = useRefs();
  const done = steps.filter((s) => s.done).length, next = steps.find((s) => !s.done)?.key;
  return (
    <section className="sec start-list" aria-labelledby="start-title">
      <div className="start-head"><div className="grow"><h2 id="start-title">{side === "in" ? `Get your field into ${APP_NAME}` : `Get your hires into ${APP_NAME}`}</h2><p className="m">{done} of {steps.length} done. Start anywhere, and come back when you like.</p></div>{onHide && <button className="link" onClick={onHide}>Hide this</button>}</div>
      <div className="bar" aria-hidden="true"><div style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ol>{steps.map((s) => (
        <li key={s.key} className={s.done ? "done" : undefined}><span className="step-mark">{s.done && <Icon name="check" size={13} />}</span>
          <div className="grow"><b>{s.title}{s.done && <span className="sr">, done</span>}</b>{!s.done && <span className="m">{s.say}</span>}</div>{!s.done && s.act(s.key === next ? "btn primary" : "btn")}</li>
      ))}</ol>
      {!onHide && can.people && !sample && <TrySample />}
    </section>
  );
}
export function useHide(companyId: number, start: boolean): [boolean, () => void] {
  const [hidden, set] = useState(start);
  return [hidden, () => { document.cookie = `start=${companyId}; path=/; max-age=31536000; samesite=lax`; set(true); }];
}
