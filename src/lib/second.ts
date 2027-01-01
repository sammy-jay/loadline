import type { DB, Row } from "@/db";
import { Refuse } from "@/actions/refuse";
import { APP_NAME } from "./app";
import { tokenId } from "./passwords";
import { checkCode, keyLink, newKey, seal, spareCodes, unseal } from "./totp";

/* The second step at sign-in: a code from an app on the phone, or one of the spare codes. */
/** With TWO_STEP=required on the server, every super admin has to have one. */
export const mustHave = (u: { role: string; second?: { on: boolean } | null }) => process.env.TWO_STEP?.trim() === "required" && u.role === "Super admin" && !u.second?.on;

/** Someone at a company, or an owner. Both have the same kind of second step. */
type Who = Pick<Row<"users">, "id" | "email" | "second">;
type Where = "users" | "owners";
const save = (tx: DB, where: Where, id: number, second: Who["second"]) => (where === "owners" ? tx.owners.set({ id }, { second }) : tx.users.set({ id }, { second }));

/** A new key. It does nothing until a code made with it was typed in once. */
export async function startSecond(tx: DB, u: Who, where: Where = "users") {
  if (u.second?.on) throw new Refuse("The second step is already on");
  const key = newKey();
  await save(tx, where, u.id, { key: seal(key), on: false, spare: [], last: 0 });
  return { key, link: keyLink(APP_NAME, u.email, key) };
}
export async function confirmSecond(tx: DB, u: Who, code: string, where: Where = "users") {
  const key = u.second && !u.second.on ? unseal(u.second.key) : null, step = key ? checkCode(key, code.replace(/\s/g, ""), new Date(), 0) : null;
  if (!u.second || u.second.on) throw new Refuse("Start again, please");
  if (!step) throw new Refuse("This code is not right. Look at the app again, a new one comes every 30 seconds.");
  const spare = spareCodes();
  await save(tx, where, u.id, { ...u.second, on: true, spare: spare.map(tokenId), last: step });
  return spare;
}
/** True when the code is right. A code, and a spare one too, works a single time. */
export async function passSecond(tx: DB, u: Who, typed: string, where: Where = "users") {
  const s = u.second, code = typed.replace(/\s/g, "").toLowerCase();
  if (!s?.on) return false;
  const key = unseal(s.key), step = key ? checkCode(key, code, new Date(), s.last) : null;
  // A key from before SECRET_KEY was set is scrambled the next time it is used.
  if (step) { await save(tx, where, u.id, { ...s, last: step, ...(s.key.startsWith("p:") ? { key: seal(key!) } : {}) }); return true; }
  const id = tokenId(code.includes("-") ? code : code.replace(/^(.{5})/, "$1-"));
  if (!s.spare.includes(id)) return false;
  await save(tx, where, u.id, { ...s, spare: s.spare.filter((x) => x !== id) });
  return true;
}
