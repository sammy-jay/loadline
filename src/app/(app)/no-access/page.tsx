import type { Metadata } from "next";
import { eq, and } from "drizzle-orm";
import { requireSession } from "@/lib/auth";
import { getDb, schema as t } from "@/db";
import { Top } from "@/components/top";
import { LinkBtn } from "@/components/ui";

export const metadata: Metadata = { title: "No access" };
export default async function Page({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const s = await requireSession(), { area } = await searchParams;
  const admins = await (await getDb()).select({ name: t.users.name }).from(t.users).where(and(eq(t.users.companyId, s.company.id), eq(t.users.role, "Super admin"), eq(t.users.status, "active")));
  const what = ["Rentals", "Service charges", "Inventory", "AGO tracker", "Backload", "People and roles", "Import"].includes(area ?? "") ? area! : "This page";
  return <><Top title={what} /><div className="empty"><b>Your role cannot open {what === "This page" ? "this page" : what.toLowerCase().replace("ago", "AGO")}</b>You are signed in as {s.user.role}. {admins.length ? `${admins.map((a) => a.name).join(" or ")} can change that on the Team page.` : ""}<div><LinkBtn href="/overview" className="primary">Go to the overview</LinkBtn></div></div></>;
}
