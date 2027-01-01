import { withSession } from "@/lib/http";
import { draft, draftInput } from "@/ai/write";
import { Refuse } from "@/actions/engine";

/** Drafts a text. Nothing is sent or saved. */
export const POST = (req: Request) => withSession(req, async (s) => {
  const i = draftInput.safeParse(await req.json().catch(() => null));
  if (!i.success) throw new Refuse(i.error.issues[0]?.message ?? "Check what you typed");
  return Response.json(await draft(s, i.data));
});
