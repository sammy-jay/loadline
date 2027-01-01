import { APP_NAME } from "@/lib/app";
import type { Metadata } from "next";
import Link from "next/link";
import { Split } from "./(public)/split";

export const metadata: Metadata = { title: "Page not found" };
export default function NotFound() {
  return <Split line="Know what is on hire, what is in stock and what is on the boat." width={380}>
    <div className="door-grid"><div><h1 className="door-h">This page is not here</h1><p className="m">The link may be old, or the address may have a typing mistake.</p></div>
      <div className="acts" style={{ marginTop: 0 }}><Link className="btn primary" href="/">Go to the front page</Link><Link className="btn" href="/overview">Open {APP_NAME}</Link></div>
      <p className="m">Looking for an answer? <Link href="/help">Help</Link></p></div>
  </Split>;
}
