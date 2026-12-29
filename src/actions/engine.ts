import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema as t, type DB } from "@/db";
import type { ActivityDetail, ActivityKind, Area, Entity } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { can, type Level, type Section } from "@/lib/roles";
import { now } from "@/lib/clock";
import { local } from "@/lib/dates";
import { sendMail } from "@/lib/mail";

export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
/** Stops a change and tells the person why. */
export class Refuse extends Error {
  constructor(message: string, public status = 400, public data?: unknown) { super(message); }
}

type LogEntry = {
  title: string; sub?: string; short?: string; before?: string | null; after?: string | null; kind: ActivityKind; area: Area; tone?: "red";
  entity?: Entity; entityId?: number; detail?: ActivityDetail; auto?: string;
};
type Mail = Omit<Parameters<typeof sendMail>[1], "companyId">;
export type Ctx = {
  tx: Tx; s: Session; companyId: number; at: Date; on: string;
  log(e: LogEntry): Promise<void>;
  hist(entity: Entity, entityId: number, text: string, who?: string): Promise<void>;
  mail(m: Mail): void;
};
type Def<S extends z.ZodType> = { input: S; need: [Section, Level] | "any"; run(c: Ctx, input: z.output<S>): Promise<unknown> };
export const action = <S extends z.ZodType>(def: Def<S>) => def as unknown as Def<z.ZodType>;
export type Actions = Record<string, Def<z.ZodType>>;

export async function perform(all: Actions, s: Session, name: string, payload: unknown, opts: { clientId?: string; madeAt?: string } = {}) {
  const def = Object.hasOwn(all, name) ? all[name] : undefined;
  if (!def) throw new Refuse("This action does not exist", 404);
  if (def.need !== "any" && !can(s.user.role, def.need[0], def.need[1])) throw new Refuse(`Your role cannot change ${def.need[0].toLowerCase()}. Ask a super admin.`, 403);
  const read = def.input.safeParse(payload);
  if (!read.success) throw new Refuse(read.error.issues[0]?.message ?? "Check what you typed");

  // Offline changes keep the time they were made, but never one in the future.
  const clock = now();
  const made = opts.madeAt && !process.env.DEMO_NOW ? new Date(opts.madeAt) : clock;
  const at = Number.isNaN(made.getTime()) || made > clock ? clock : made;
  const companyId = s.company.id;
  const mails: Mail[] = [];
  const db = await getDb();
  const result = await db.transaction(async (tx) => {
    const key = opts.clientId ? `${companyId}:${opts.clientId}` : null;
    if (key) {
      const [fresh] = await tx.insert(t.changes).values({ id: key, companyId, action: name, at: clock }).onConflictDoNothing().returning();
      if (!fresh) return (await tx.select().from(t.changes).where(eq(t.changes.id, key)))[0]?.result;
    }
    const ctx: Ctx = {
      tx, s, companyId, at, on: local(at).date,
      async log({ auto, detail, ...e }) {
        await tx.insert(t.activity).values({ companyId, at, who: auto ? "Loadline" : s.user.name, whoSub: auto ?? s.user.role, ...e, detail: detail ?? {} });
      },
      async hist(entity, entityId, text, who = s.user.name) { await tx.insert(t.history).values({ companyId, entity, entityId, at, who, text }); },
      mail(m) { mails.push(m); },
    };
    const out = (await def.run(ctx, read.data)) ?? null;
    if (key) await tx.update(t.changes).set({ result: out }).where(eq(t.changes.id, key));
    return out;
  });
  let mail: "sent" | "kept" | "failed" | undefined;
  for (const m of mails) mail = await sendMail(db, { companyId, ...m });
  return { result, mail };
}

/** Finds one record of this company, or stops. */
export async function find<K extends "rentals" | "contractors" | "stock" | "tanks" | "backloads" | "backloadLines" | "invoices" | "files" | "sites" | "users" | "agoDeliveries" | "deliveries" | "activity" | "imports" | "reportSchedules">(c: Ctx, table: K, id: number, what: string): Promise<(typeof t)[K]["$inferSelect"]> {
  const x = t[table] as typeof t.rentals;
  const [row] = await c.tx.select().from(x).where(and(eq(x.id, id), eq(x.companyId, c.companyId)));
  if (!row) throw new Refuse(`${what} was not found. It may have been removed.`, 404);
  return row as unknown as (typeof t)[K]["$inferSelect"];
}
/** The next RN-1064, MAT-0508 or BL-0420. */
export async function nextCode(c: Ctx, table: "rentals" | "stock" | "backloads", prefix: string, first: number, width: number) {
  const codes = table === "backloads"
    ? (await c.tx.select({ v: t.backloads.number }).from(t.backloads).where(eq(t.backloads.companyId, c.companyId)))
    : table === "rentals" ? (await c.tx.select({ v: t.rentals.code }).from(t.rentals).where(eq(t.rentals.companyId, c.companyId)))
      : (await c.tx.select({ v: t.stock.code }).from(t.stock).where(eq(t.stock.companyId, c.companyId)));
  const top = codes.reduce((n, x) => Math.max(n, +(x.v.match(/^[A-Z]+-(\d+)$/)?.[1] ?? 0)), first - 1);
  return (step = 1) => `${prefix}-${String(top + step).padStart(width, "0")}`;
}

// Things people type
export const text = (what: string, max = 200) => z.string({ error: `Fill in ${what}` }).trim().min(1, `Fill in ${what}`).max(max, `${what[0].toUpperCase()}${what.slice(1)} is too long`);
export const maybe = (max = 200) => z.string().trim().max(max).optional().transform((v) => v || null);
export const id = z.number().int().positive();
export const day = (what: string) => z.string({ error: `Fill in ${what}` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${what[0].toUpperCase()}${what.slice(1)} is not a real date`);
export const amount = (what: string) => z.number({ error: `${what[0].toUpperCase()}${what.slice(1)} must be a number` }).positive(`${what[0].toUpperCase()}${what.slice(1)} must be more than zero`).max(1e13);
export const email = z.email("That email address does not look right").trim().toLowerCase().max(200);
export { z, t };
