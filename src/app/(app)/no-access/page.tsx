import { Icon } from "@/components/icons";
import type { Metadata } from "next";
import { requireSession } from "@/lib/auth";
import { getDb } from "@/db";
import { ACCESS, sectionName, type Section } from "@/lib/roles";
import { roleName } from "@/lib/sides";
import { Top } from "@/components/top";
import { LinkBtn } from "@/components/ui";

export const metadata: Metadata = { title: "No access" };
export default async function Page({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const s = await requireSession(), { area } = await searchParams;
  const admins = await (await getDb()).users.find({ companyId: s.company.id, role: "Super admin", status: "active" });
  const what = area === "Import" ? "Import" : Object.hasOwn(ACCESS, area ?? "") ? sectionName(area as Section, s.side) : "This page";
  return <><Top title={what} /><div className="empty"><span className="empty-mark"><Icon name="team" size={20} /></span><b>Your role cannot open {what === "This page" ? "this page" : what.toLowerCase().replace("ago", "AGO")}</b>You are signed in as {roleName(s.user.role, s.side)}. {admins.length ? `${admins.map((a) => a.name).join(" or ")} can change that on the Team page.` : ""}<div><LinkBtn href="/overview" className="primary">Go to the overview</LinkBtn></div></div></>;
}
