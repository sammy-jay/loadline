"use client";
import { useState } from "react";
import { Field } from "./ui";

type Out = { error?: string; key?: string; qr?: { d: string; size: number }; spare?: string[] };
const send = async (to: string, body: object): Promise<Out> => { try { const r = await fetch(to, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); return await r.json(); } catch { return { error: "There is no connection right now" }; } };
/** Turning the second sign-in step on or off: a code from an app on the phone, asked after the password. `swap`: it cannot be turned off, only moved to another phone. */
export function SecondStep({ on, onChange, api = "/api/second", swap }: { on: boolean; onChange?: (on: boolean) => void; api?: string; swap?: boolean }) {
  const [at, setAt] = useState<"" | "scan" | "off" | "spare">(""), [x, setX] = useState<Out>({}), [code, setCode] = useState(""), [word, setWord] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async (body: object, then: (o: Out) => void) => { setBusy(true); setError(""); const o = await send(api, body); setBusy(false); if (o.error) setError(o.error); else then(o); };
  const wrong = error && <p className="error" role="alert" style={{ marginTop: 10 }}>{error}</p>;
  if (at === "spare") return <div><p><b className="b">It is on.</b> Keep these spare codes somewhere safe, away from your phone. Each one works once.</p><ul className="spares">{x.spare!.map((s) => <li key={s}>{s}</li>)}</ul><div className="acts"><button className="btn" onClick={() => void navigator.clipboard?.writeText(x.spare!.join("\n"))}>Copy them</button><button className="btn primary" onClick={() => { setAt(""); onChange?.(true); }}>I kept them</button></div></div>;
  if (at === "scan") return (
    <form className="scan" onSubmit={(e) => { e.preventDefault(); void go({ do: "confirm", code }, (o) => { setX(o); setAt("spare"); }); }}>
      <svg viewBox={`-4 -4 ${x.qr!.size + 8} ${x.qr!.size + 8}`} role="img" aria-label="Code to scan" shapeRendering="crispEdges"><rect x="-4" y="-4" width={x.qr!.size + 8} height={x.qr!.size + 8} fill="#fff" /><path d={x.qr!.d} /></svg>
      <div><p>Scan this with an authenticator app, such as Google Authenticator or Microsoft Authenticator. No camera? Type this key into the app:</p><p className="key">{x.key!.match(/.{1,4}/g)!.join(" ")}</p>
        <Field label="The six digits the app shows" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus />{wrong}
        <div className="acts"><button type="button" className="btn" onClick={() => setAt("")}>Cancel</button><button className="btn primary" disabled={busy || code.replace(/\s/g, "").length !== 6}>Turn it on</button></div></div>
    </form>
  );
  if (at === "off") return (
    <form onSubmit={(e) => { e.preventDefault(); void go({ do: "off", code, password: word }, () => { setAt(""); setCode(""); setWord(""); onChange?.(false); }); }}>
      {swap && <p style={{ marginBottom: 12 }}>You then scan a new code with the other phone.</p>}<div className="grid2"><Field label="Your password" type="password" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="current-password" autoFocus /><Field label={swap ? "A code from the app, or a spare one" : "A code from the app"} value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" /></div>{wrong}
      <div className="acts"><button type="button" className="btn" onClick={() => setAt("")}>{swap ? "Cancel" : "Keep it on"}</button><button className="btn primary" disabled={busy || !word || !code}>{swap ? "Go on" : "Turn it off"}</button></div>
    </form>
  );
  return <div><p>{on ? "It is on. After your password, you type a code from your phone." : "It is off. With it on, a stolen password is not enough to get in."}</p>{wrong}<div className="acts">{on ? <button className="btn" onClick={() => { setError(""); setAt("off"); }}>{swap ? "Use another phone" : "Turn it off"}</button> : <button className="btn primary" disabled={busy} onClick={() => void go({ do: "start" }, (o) => { setX(o); setAt("scan"); })}>Turn it on</button>}</div></div>;
}
