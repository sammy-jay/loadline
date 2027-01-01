import qrcode from "qrcode-generator";

/** A QR code as one drawing path, with how many squares wide it is. Four squares of white belong around it. */
export function qr(text: string) {
  const q = qrcode(0, "M");
  q.addData(text); q.make();
  const size = q.getModuleCount();
  let d = "";
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (q.isDark(y, x)) { let n = 1; while (x + n < size && q.isDark(y, x + n)) n++; d += `M${x} ${y}h${n}v1h-${n}z`; x += n - 1; }
  return { d, size };
}
