import { APP_NAME } from "@/lib/app";
import type { ReactNode } from "react";
import Link from "next/link";
import { Mark } from "@/components/icons";
import { SeaArt } from "@/components/scenes";

/** The blue half and the form half, shared by every page before sign-in. */
export function Split({ line, width = 320, children }: { line: string; width?: number; children: ReactNode }) {
  return (
    <div className="door">
      <div className="door-art"><Link href="/" className="door-brand"><Mark size={20} />{APP_NAME}</Link><SeaArt className="door-sea" /><p>{line}</p></div>
      <main className="door-form"><div style={{ width: "100%", maxWidth: width, display: "grid", gap: 14 }}>{children}</div></main>
    </div>
  );
}
