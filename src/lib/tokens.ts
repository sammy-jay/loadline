import { and, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema as t } from "@/db";
import { tokenId } from "./passwords";

/** Finds an invite or reset link that still works. */
export async function readToken(token: string, kind: "invite" | "reset") {
  const db = await getDb();
  const [row] = await db.select({ token: t.tokens, user: t.users, company: t.companies }).from(t.tokens)
    .innerJoin(t.users, eq(t.users.id, t.tokens.userId)).innerJoin(t.companies, eq(t.companies.id, t.users.companyId))
    .where(and(eq(t.tokens.id, tokenId(token)), eq(t.tokens.kind, kind), isNull(t.tokens.usedAt), gt(t.tokens.expiresAt, new Date())));
  return row && row.user.status !== "removed" ? { name: row.user.name, email: row.user.email, role: row.user.role, company: row.company.name } : null;
}
