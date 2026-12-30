"use client";
import { useEffect, useRef, useState } from "react";
import type { Clash } from "@/lib/same";
import { dm, local } from "@/lib/dates";

export type Answer = Record<string, "mine" | "theirs">;
/** Two people changed the same field. Shows both values, and nothing is thrown away until this person chooses. */
export function ClashBox({ clash, today, onDone }: { clash: Clash; today: string; onDone(a: Answer | null): void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [pick, setPick] = useState<Answer>({});
  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  const at = clash.at && local(clash.at), left = clash.fields.filter((f) => !pick[f.key]).length;
  return (
    <dialog ref={box} className="veil" aria-labelledby="clash-title" onCancel={(e) => { e.preventDefault(); onDone(null); }}>
      <form className="pop" style={{ "--w": "560px" } as never} onSubmit={(e) => { e.preventDefault(); if (!left) onDone(pick); }}>
        <header><div className="grow"><h2 id="clash-title">{clash.by} changed this too</h2><div className="s">{clash.title}{at ? `, ${at.date === today ? "today" : dm(at.date)} at ${at.time}` : ""}. Choose what to keep.</div></div></header>
        <div className="body">
          {clash.fields.map((f) => (
            <fieldset key={f.key} className="clash"><legend>{f.label}<span className="s">It was {f.was === "Blank" ? "blank" : f.was}</span></legend>
              {(["mine", "theirs"] as const).map((k) => <label key={k} className="choice"><input type="radio" name={f.key} checked={pick[f.key] === k} onChange={() => setPick({ ...pick, [f.key]: k })} />
                <span className="grow min0"><span className="s" style={{ display: "block" }}>{k === "mine" ? "You wrote" : `${clash.by} wrote`}</span><b className="wrap">{f[k]}</b></span></label>)}
            </fieldset>))}
          <p className="m">Everything else you both changed is kept as it is.</p>
        </div>
        <div className="foot"><button type="button" className="btn" onClick={() => onDone(null)}>Go back</button>
          {clash.fields.length > 1 && <button type="button" className="btn" onClick={() => onDone(Object.fromEntries(clash.fields.map((f) => [f.key, "theirs"])))}>Keep all of theirs</button>}
          <button className="btn primary" disabled={left > 0}>{left && clash.fields.length > 1 ? `${left} left to choose` : "Save"}</button></div>
      </form>
    </dialog>
  );
}
