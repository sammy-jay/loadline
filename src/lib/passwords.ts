import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const run = (password: string, salt: Buffer) => new Promise<Buffer>((ok, no) => scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? no(e) : ok(k))));

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await run(password, salt)).toString("hex")}`;
}
export async function checkPassword(password: string, stored: string | null) {
  // Do the same work for unknown accounts, so timing gives nothing away.
  const [salt, key] = (stored ?? `${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  const a = await run(password, Buffer.from(salt, "hex"));
  const same = timingSafeEqual(a, Buffer.from(key, "hex"));
  return same && stored !== null;
}
export const newToken = () => randomBytes(32).toString("base64url");
export const tokenId = (token: string) => createHash("sha256").update(token).digest("hex");
