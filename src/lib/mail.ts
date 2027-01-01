import { APP_NAME } from "@/lib/app";
import type { DB } from "@/db";
import type { Entity, Message } from "@/db/schema";
import { letterHtml } from "./letter";
import { now } from "./clock";
import { tellOwners } from "./owner-room";

export type Mail = { companyId: number | null; to: string; subject: string; body: string; html?: string; entity?: Entity; entityId?: number; attachments?: { filename: string; content: Buffer }[]; replyTo?: string };
export const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** The mailbox emails go out from, or null when none is connected yet. */
export function mailbox() {
  const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = process.env, port = Number(process.env.SMTP_PORT) || 465;
  return host && user && pass ? { host, port, user, pass, from: process.env.MAIL_FROM || `${APP_NAME} <${user}>` } : null;
}
const addresses = (to: string) => to.match(/[^\s,;<>"]+@[^\s,;<>"]+/g);

/** Writes emails down. They go out with `deliver`, right after the change they belong to is saved. */
export async function post(tx: DB, mails: Mail[]): Promise<"kept" | "waiting"> {
  const box = mailbox(), at = now();
  let went: "kept" | "waiting" = "kept";
  await tx.messages.addAll(mails.map((m) => {
    const go = box && addresses(m.to);
    if (go) went = "waiting";
    return { ...m, status: go ? "waiting" as const : "kept" as const, at, nextAt: new Date() };
  }));
  return went;
}

const WAIT = [1, 5, 15, 60, 180, 360, 720];
/** An address that does not exist will not start to, so trying again is no use. */
const hopeless = (e: { responseCode?: number; command?: string }) => (e.responseCode ?? 0) >= 550 && e.command !== "AUTH" && e.command !== "CONN";

let line: { key: string; transport: import("nodemailer").Transporter } | undefined;
async function transport() {
  const box = mailbox()!, key = JSON.stringify(box);
  if (line?.key !== key) {
    line?.transport.close();
    const { createTransport } = await import("nodemailer");
    line = { key, transport: createTransport({
      host: box.host, port: box.port, secure: box.port === 465, requireTLS: box.port !== 465 && !/^(localhost|127\.)/.test(box.host), auth: { user: box.user, pass: box.pass },
      pool: true, maxConnections: 2, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 60000,
    }) };
  }
  return line.transport;
}
/** Sends one email straight away and says what went wrong. Used by the test button. */
export async function sendNow(m: Mail) {
  await (await transport()).sendMail({ from: mailbox()!.from, to: addresses(m.to)!, replyTo: m.replyTo, subject: m.subject, text: m.body, html: m.html ?? letterHtml(m.body), attachments: m.attachments });
}

/** Sends everything that is waiting. One that fails is tried again later, up to a day. Two servers never send the same one. */
export async function deliver(db: DB, most = 200) {
  if (!mailbox()) return { sent: 0, failed: 0 };
  let sent = 0, failed = 0;
  const one = async () => {
    while (sent + failed < most) {
      const clock = new Date();
      // Taking it moves its next turn five minutes on. If this server stops half way, another one picks it up then.
      const m = await db.messages.take({ status: { $in: ["waiting", "sending"] }, nextAt: { $lte: clock } }, { status: "sending", nextAt: new Date(+clock + 5 * 60000) }, { tries: 1 });
      if (!m) return;
      try {
        await sendNow({ ...m, html: m.html ?? undefined, replyTo: m.replyTo ?? undefined, attachments: m.attachments ?? undefined, entity: undefined, entityId: undefined });
        await db.messages.set({ id: m.id }, { status: "sent", sentAt: now(), error: null, attachments: null });
        sent++;
      } catch (e) {
        failed++;
        const stop = hopeless(e as object) || m.tries > WAIT.length, error = why(e);
        console.error(`Email ${m.id} was not sent: ${error}`);
        await db.messages.set({ id: m.id }, { status: stop ? "failed" : "waiting", error, nextAt: new Date(+clock + (WAIT[m.tries - 1] ?? 720) * 60000), ...(stop ? { attachments: null, lostFiles: !!m.attachments?.length } : {}) } satisfies Partial<Message>);
      }
    }
  };
  await Promise.all([one(), one()]);
  if (sent + failed) await tellOwners(db).catch(() => {});
  return { sent, failed };
}
/** The mail server's answer, in words. */
export function why(e: unknown) {
  const x = e as { code?: string; responseCode?: number; message?: string };
  if (x.code === "EAUTH") return "The mailbox did not accept the user name or password";
  if (x.code === "ENOTFOUND" || x.code === "EDNS" || x.code === "ECONNREFUSED") return "The mail server could not be found. Check the host and port.";
  if (x.code === "ETIMEDOUT" || x.code === "ECONNECTION" || x.code === "ESOCKET") return "The mail server did not answer";
  return (x.message ?? "The email was not accepted").slice(0, 300);
}
