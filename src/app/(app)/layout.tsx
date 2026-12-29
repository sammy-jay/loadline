import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { requireSession } from "@/lib/auth";
import { loadShell } from "@/data/shell";
import { LiveProvider } from "@/components/live";
import { Nav } from "@/components/nav";
import { Pops } from "@/components/pops";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const s = await requireSession();
  const refs = await loadShell(s);
  const small = (await cookies()).get("menu")?.value === "small";
  return (
    <LiveProvider refs={refs}>
      <div className="app"><Nav small={small} /><main className="panel">{children}</main></div>
      <Suspense><Pops /></Suspense>
    </LiveProvider>
  );
}
