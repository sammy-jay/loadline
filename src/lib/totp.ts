import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/* Sign-in codes as every authenticator app makes them: six digits, new every 30 seconds (RFC 6238). */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
export const newKey = () => { let bits = "", out = ""; for (const b of randomBytes(20)) bits += b.toString(2).padStart(8, "0"); for (let n = 0; n < bits.length; n += 5) out += LETTERS[parseInt(bits.slice(n, n + 5), 2)]; return out; };
function bytes(key: string) {
  let bits = "";
  for (const c of key) bits += LETTERS.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from(Array.from({ length: Math.floor(bits.length / 8) }, (_, n) => parseInt(bits.slice(n * 8, n * 8 + 8), 2)));
}
export const stepOf = (at: Date) => Math.floor(+at / 30000);
export function codeAt(key: string, step: number) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", bytes(key)).update(msg).digest(), at = h[19] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1e6).padStart(6, "0");
}
/** The step a code belongs to, with half a minute either way for clocks that run a little off. Null when it is wrong, or was used before. */
export function checkCode(key: string, code: string, at: Date, last: number): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  for (const n of [0, -1, 1]) { const step = stepOf(at) + n; if (step > last && timingSafeEqual(Buffer.from(codeAt(key, step)), Buffer.from(code))) return step; }
  return null;
}
export const spareCodes = () => Array.from({ length: 8 }, () => randomBytes(5).toString("hex").replace(/^(.{5})/, "$1-"));
export const keyLink = (app: string, email: string, key: string) => `otpauth://totp/${encodeURIComponent(app)}:${encodeURIComponent(email)}?secret=${key}&issuer=${encodeURIComponent(app)}`;

/** With SECRET_KEY set on the server, the shared key is of no use to someone who only has the database. */
const lock = () => { const s = process.env.SECRET_KEY?.trim(); return s ? createHash("sha256").update(s).digest() : null; };
export function seal(key: string) {
  const k = lock();
  if (!k) return `p:${key}`;
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", k, iv), body = Buffer.concat([c.update(key, "utf8"), c.final()]);
  return `v1:${Buffer.concat([iv, c.getAuthTag(), body]).toString("base64")}`;
}
export function unseal(stored: string): string | null {
  if (stored.startsWith("p:")) return stored.slice(2);
  const k = lock();
  if (!k) return null;
  try { const b = Buffer.from(stored.slice(3), "base64"), d = createDecipheriv("aes-256-gcm", k, b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8"); } catch { return null; }
}
