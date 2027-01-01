import { APP_NAME } from "@/lib/app";
import { NextResponse } from "next/server";
import { withSession } from "@/lib/http";
import { mailbox, sendNow, why } from "@/lib/mail";
import { firstWord } from "@/lib/format";
import { Refuse } from "@/actions/engine";

/** Sends one email to the person who asks, and says straight away whether the mailbox works. */
export const POST = (req: Request) => withSession(req, async (s) => {
  if (s.user.role !== "Super admin") throw new Refuse("Only a super admin can test the mailbox", 403);
  if (!mailbox()) throw new Refuse("No mailbox is connected yet");
  try {
    await sendNow({ companyId: s.company.id, to: `${s.user.name} <${s.user.email}>`, subject: `${APP_NAME} can send email`, body: `Hello ${firstWord(s.user.name)},\n\nThis is the test you asked for. The mailbox works, so alerts, reports and invites go out from here.\n\n${APP_NAME}` });
  } catch (e) { throw new Refuse(`${why(e)}.`.replace(/\.\.$/, "."), 502); }
  return NextResponse.json({ to: s.user.email });
});
