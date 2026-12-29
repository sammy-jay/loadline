import type { DB } from "@/db";
import { messages, type Entity } from "@/db/schema";
import { now } from "./clock";

type Mail = { companyId: number | null; to: string; subject: string; body: string; entity?: Entity; entityId?: number; attachments?: { filename: string; content: Buffer }[] };

/** Every message is kept. It is only sent when SMTP_URL is set. */
export async function sendMail(db: DB, m: Mail): Promise<"sent" | "kept" | "failed"> {
  let status: "sent" | "kept" | "failed" = "kept";
  const addresses = m.to.match(/[^\s,;<>]+@[^\s,;<>]+/g);
  if (process.env.SMTP_URL && addresses) {
    try {
      const { createTransport } = await import("nodemailer");
      await createTransport(process.env.SMTP_URL).sendMail({ from: process.env.MAIL_FROM, to: addresses, subject: m.subject, text: m.body, attachments: m.attachments });
      status = "sent";
    } catch (e) {
      console.error("Email failed", e);
      status = "failed";
    }
  }
  await db.insert(messages).values({ companyId: m.companyId, to: m.to, subject: m.subject, body: m.body, status, at: now(), entity: m.entity, entityId: m.entityId });
  return status;
}
export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
