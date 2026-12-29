import type { Role } from "@/db/schema";
import { can } from "@/lib/roles";
import type { ActivityRow } from "./tables";

/** Money, and who has access, are only shown to people whose role covers them. */
export function canSeeActivity(role: Role, a: Pick<ActivityRow, "area">) {
  if (a.area === "Payments") return can(role, "Service charges", "View");
  if (a.area === "Backload") return can(role, "Backload", "View");
  return true;
}
