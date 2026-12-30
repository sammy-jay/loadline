"use client";
import { useEffect } from "react";
import { Split } from "./split";

export default function Failed({ error, retry }: { error: Error; retry(): void }) {
  useEffect(() => console.error(error), [error]);
  return <Split line="Know what is on hire, what is in stock and what is on the boat." width={380}><div className="door-grid" role="alert"><div><h1 className="door-h">This page could not be shown</h1><p className="m">The mistake is on our side. Try again in a moment.</p></div><div><button className="btn primary" onClick={() => retry()}>Try again</button></div></div></Split>;
}
