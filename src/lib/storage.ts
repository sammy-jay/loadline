import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const ROOT = () => process.env.STORAGE_DIR || path.join(/*turbopackIgnore: true*/ process.cwd(), "storage");
export const MAX_BYTES = 25 * 1024 * 1024;
/** What people may upload, by file ending. The type is never taken from the browser. */
export const TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xls: "application/vnd.ms-excel", csv: "text/csv",
};
const SIGNATURES: Record<string, number[]> = { pdf: [0x25, 0x50, 0x44, 0x46], jpg: [0xff, 0xd8, 0xff], jpeg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47], xlsx: [0x50, 0x4b] };
export const ending = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";
/** True when the first bytes agree with the file ending. */
export const looksRight = (name: string, data: Uint8Array) => (SIGNATURES[ending(name)] ?? []).every((b, i) => data[i] === b);

export async function keep(companyId: number, data: Uint8Array) {
  const key = `${companyId}/${randomUUID()}`;
  const file = path.join(ROOT(), key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
  return key;
}
export async function fetchKept(key: string) {
  if (!/^\d+\/[0-9a-f-]{36}$/.test(key)) throw new Error("Bad storage key");
  return readFile(path.join(ROOT(), key));
}
