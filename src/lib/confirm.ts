import type { DB, Row } from "@/db";
import { APP_NAME } from "./app";
import { firstWord } from "./format";
import { appUrl, post } from "./mail";
import { newToken, tokenId } from "./passwords";

/** Sends the link that shows an address belongs to the person who typed it. Only the newest link works. */
export async function askToConfirm(tx: DB, user: Pick<Row<"users">, "id" | "name" | "email">, companyId: number) {
  const token = newToken();
  await tx.tokens.remove({ userId: user.id, kind: "verify" });
  await tx.tokens.add({ id: tokenId(token), kind: "verify", userId: user.id, expiresAt: new Date(Date.now() + 3 * 86400000) });
  await post(tx, [{ companyId, to: `${user.name} <${user.email}>`, subject: `Confirm your email for ${APP_NAME}`, body: `Hello ${firstWord(user.name)},\n\nConfirm that this address is yours. After that you can invite people and share hires. The link works for 3 days.\n${appUrl()}/confirm/${token}\n\nIf you did not sign up, you can ignore this.\n\n${APP_NAME}`, entity: "user", entityId: user.id }]);
}
