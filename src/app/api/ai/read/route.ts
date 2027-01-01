import { withSession } from "@/lib/http";
import { Refuse } from "@/actions/engine";
import { can } from "@/lib/roles";
import { ending, looksRight, MAX_BYTES, TYPES } from "@/lib/storage";
import { readPaper } from "@/ai/read";

/** Reads a file to fill in a form. The file is not kept. */
export const POST = (req: Request) => withSession(req, async (s) => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES + 1e6) throw new Refuse("This file is too large", 413);
  const form = await req.formData(), file = form.get("file"), kind = form.get("kind");
  if (!(file instanceof File) || (kind !== "invoice" && kind !== "waybill")) throw new Refuse("Pick a file");
  if (!can(s.user.role, kind === "invoice" ? "Service charges" : "Inventory", "Edit")) throw new Refuse("Your role cannot do this", 403);
  const data = new Uint8Array(await file.arrayBuffer());
  if (!TYPES[ending(file.name)] || !data.length || !looksRight(file.name, data)) throw new Refuse("Pick a PDF, JPG or PNG file");
  return Response.json(await readPaper(s, kind, TYPES[ending(file.name)], data));
});
