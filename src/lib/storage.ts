import { randomUUID } from "node:crypto";
import { getDb, uploads } from "@/db";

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

/** Keeps a file in the database, in pieces, so it is backed up with everything else. */
export async function keep(companyId: number, data: Uint8Array) {
  const key = `${companyId}/${randomUUID()}`, box = uploads(await getDb());
  await new Promise<void>((ok, no) => { const to = box.openUploadStream(key); to.once("finish", ok); to.once("error", no); to.end(Buffer.from(data.buffer, data.byteOffset, data.byteLength)); });
  return key;
}
export async function fetchKept(key: string) {
  const parts: Buffer[] = [];
  for await (const p of uploads(await getDb()).openDownloadStreamByName(key)) parts.push(p as Buffer);
  return Buffer.concat(parts);
}
export async function dropKept(key: string) {
  const box = uploads(await getDb());
  for await (const f of box.find({ filename: key })) await box.delete(f._id);
}
/** Everything a company ever uploaded. */
export async function dropCompanyFiles(companyId: number) {
  const box = uploads(await getDb());
  for await (const f of box.find({ filename: { $regex: `^${companyId}/` } })) await box.delete(f._id);
}
