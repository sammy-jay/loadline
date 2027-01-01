import { crc32, deflateRawSync } from "node:zlib";

/** Puts files into one .zip, the plain kind every computer opens. */
export function zip(files: { name: string; data: Buffer }[], at = new Date()): Buffer {
  const time = (at.getUTCHours() << 11) | (at.getUTCMinutes() << 5), date = ((at.getUTCFullYear() - 1980) << 9) | ((at.getUTCMonth() + 1) << 5) | at.getUTCDate();
  const parts: Buffer[] = [], list: Buffer[] = [], seen = new Set<string>();
  let where = 0;
  for (const f of files) {
    // No path can climb out of the folder it is unpacked in, and two files never share a name.
    const clean = f.name.split("/").map((p) => p.replace(/[\\:*?"<>|\u0000-\u001f]/g, " ").replace(/^\.+/, "").trim().slice(0, 120) || "file").join("/");
    let name = clean;
    for (let n = 2; seen.has(name.toLowerCase()); n++) name = clean.replace(/(\.[a-z0-9]+)?$/i, ` ${n}$1`);
    seen.add(name.toLowerCase());
    const title = Buffer.from(name, "utf8"), body = deflateRawSync(f.data), head = Buffer.alloc(26);
    head.writeUInt16LE(20, 0); head.writeUInt16LE(0x800, 2); head.writeUInt16LE(8, 4); head.writeUInt16LE(time, 6); head.writeUInt16LE(date, 8); head.writeUInt32LE(crc32(f.data) >>> 0, 10); head.writeUInt32LE(body.length, 14); head.writeUInt32LE(f.data.length, 18); head.writeUInt16LE(title.length, 22);
    parts.push(Buffer.from([0x50, 0x4b, 3, 4]), head, title, body);
    const more = Buffer.alloc(14);
    more.writeUInt32LE(where, 10);
    list.push(Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), head, more, title);
    where += 30 + title.length + body.length;
  }
  const index = Buffer.concat(list), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(index.length, 12); end.writeUInt32LE(where, 16);
  return Buffer.concat([...parts, index, end]);
}
/** A table as text. Anything a spreadsheet would run as a formula is turned into plain words first. */
export const csv = (rows: unknown[][]) => "\ufeff" + rows.map((r) => r.map((v) => { const s = v === null || v === undefined ? "" : v instanceof Date ? v.toISOString() : typeof v === "object" ? JSON.stringify(v) : String(v), safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe; }).join(",")).join("\r\n") + "\r\n";
