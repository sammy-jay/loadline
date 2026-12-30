import { getDb } from "@/db";
import { tokenId } from "./passwords";

/** Finds an invite or reset link that still works. */
export async function readToken(token: string, kind: "invite" | "reset") {
  const db = await getDb();
  const row = await db.tokens.one({ id: tokenId(token), kind, usedAt: null, expiresAt: { $gt: new Date() } });
  const user = row && (await db.users.one({ id: row.userId }));
  if (!user || user.status === "removed") return null;
  const company = await db.companies.one({ id: user.companyId });
  return company ? { name: user.name, email: user.email, role: user.role, company: company.name } : null;
}
