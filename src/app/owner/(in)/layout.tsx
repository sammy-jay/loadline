import type { ReactNode } from "react";
import { requireOwner } from "@/owner/auth";
import { readOwnerView } from "@/owner/views";
import { OwnerProvider } from "@/owner/ui/live";
import { OwnerNav } from "@/owner/ui/shell";

export const dynamic = "force-dynamic";
export default async function Layout({ children }: { children: ReactNode }) {
  const first = (await readOwnerView(await requireOwner(), "shell"))!;
  return <OwnerProvider first={first}><div className="app own"><OwnerNav /><main className="panel">{children}</main></div></OwnerProvider>;
}
