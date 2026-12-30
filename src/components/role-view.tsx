"use client";
import { useState } from "react";
import { ACCESS, approvalLabel, ROLES } from "@/lib/roles";
import type { Role } from "@/db/schema";

/** What one role can do, picked from a list. The full table is too wide for a phone. */
export function RoleView({ first = "Manager" }: { first?: Role }) {
  const [role, setRole] = useState<Role>(first);
  return (
    <div className="ph role-view">
      <label className="field">Role<select className="input" value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
      <dl>
        {Object.entries(ACCESS).map(([area, by]) => <div key={area} className="kv"><dt>{area}</dt><dd className={by[role] === "Full" ? "green" : by[role] === "None" ? "m" : by[role] === "View" ? undefined : "lvl"}>{by[role]}</dd></div>)}
        <div className="kv"><dt>Approves payments up to</dt><dd>{approvalLabel(role)}</dd></div>
      </dl>
    </div>
  );
}
