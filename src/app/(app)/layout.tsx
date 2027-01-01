import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { requireSession } from "@/lib/auth";
import { readView } from "@/data/views";
import { LiveProvider } from "@/components/live";
import { Nav } from "@/components/nav";
import { Hints, Notices, PayLine } from "@/components/notices";
import { Pops } from "@/components/pops";

export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const s = await requireSession();
  const first = (await readView(s, "shell", {}))!;
  const jar = await cookies(), small = jar.get("menu")?.value === "small", seen = (jar.get("notices")?.value ?? "").split(".").map(Number).filter(Boolean);
  return (
    <LiveProvider first={first}>
      <div className="app"><Nav small={small} /><main className="panel"><PayLine /><Hints /><Notices seen={seen} />{children}</main></div>
      <Suspense><Pops /></Suspense>
    </LiveProvider>
  );
}
