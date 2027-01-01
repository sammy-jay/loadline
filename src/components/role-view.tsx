"use client";
import { useState } from "react";
import { ACCESS, approvalLabel, ROLES, sectionName, sectionsOf } from "@/lib/roles";
import { roleName } from "@/lib/sides";
import type { Role, Side } from "@/db/schema";

/** What one role can do, picked from a list. The full table is too wide for a phone. */
export function RoleView({ first = "Manager", side = "in", sides = [side] }: { first?: Role; side?: Side; sides?: Side[] }) {
  const [role, setRole] = useState<Role>(first);
  return (
    <div className="ph role-view">
      <label className="field">Role<select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r} value={r}>{roleName(r, side)}</option>)}</select></label>
      <dl>
        {sectionsOf(sides).map((area) => [area, ACCESS[area]] as const).map(([area, by]) => <div key={area} className="kv"><dt>{sectionName(area, side)}</dt><dd className={by[role] === "Full" ? "green" : by[role] === "None" ? "m" : by[role] === "View" ? undefined : "lvl"}>{by[role]}</dd></div>)}
        <div className="kv"><dt>Approves payments up to</dt><dd>{approvalLabel(role)}</dd></div>
      </dl>
    </div>
  );
}
