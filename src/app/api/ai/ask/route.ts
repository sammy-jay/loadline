import { z } from "zod";
import { withSession } from "@/lib/http";
import { Refuse } from "@/actions/engine";
import { pickQuery } from "@/ai/pick";

/** Finds which ready-made question someone means. The answer itself is worked out by the page. */
export const POST = (req: Request) => withSession(req, async (s) => {
  const i = z.object({ question: z.string().trim().min(3, "Type a question").max(300, "Keep it under 300 letters") }).safeParse(await req.json().catch(() => null));
  if (!i.success) throw new Refuse(i.error.issues[0].message);
  return Response.json(await pickQuery(s, i.data.question));
});
