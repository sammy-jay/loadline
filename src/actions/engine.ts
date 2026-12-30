import { z } from "zod";
import { getDb, type DB, type Row } from "@/db";
import type { ActivityDetail, ActivityKind, Area, Entity } from "@/db/schema";
import type { Session } from "@/lib/auth";
import { can, type Level, type Section } from "@/lib/roles";
import { now } from "@/lib/clock";
import { local } from "@/lib/dates";
import { post, type Mail } from "@/lib/mail";
import { same, type Clash } from "@/lib/same";
import type { AlertKind } from "@/lib/alert-kinds";
import { isLocked, LOCKED } from "@/billing/state";

export type Tx = DB;
/** Stops a change and tells the person why. */
export class Refuse extends Error {
  constructor(message: string, public status = 400, public data?: unknown) { super(message); }
}

type LogEntry = {
  title: string; sub?: string; short?: string; before?: string | null; after?: string | null; kind: ActivityKind; area: Area; tone?: "red";
  entity?: Entity; entityId?: number; detail?: ActivityDetail; auto?: string;
};
export type Letter = Omit<Mail, "companyId">;
type Field = { label: string; now: unknown; mine: unknown; say?(v: unknown): string };
export type Ctx = {
  tx: Tx; s: Session; companyId: number; at: Date; on: string;
  log(e: LogEntry): Promise<void>;
  hist(entity: Entity, entityId: number, text: string, who?: string): Promise<void>;
  mail(m: Letter): void;
  /** Something that happened, for the people who want an email about it. The person who did it does not get one. */
  tell(kind: AlertKind, e: { title: string; sub: string; href: string; tone?: "red" | "yellow" | "blue"; siteId?: number | null }): Promise<void>;
  /** True when the person had this field in front of them. Always true when they did not say what they saw. */
  knew(key: string): boolean;
  /** What a field held when the person started, if they said so. */
  saw(key: string): unknown;
  /** True when they chose someone else's value, so there may be nothing left to change. */
  took: boolean;
  /**
   * Puts someone's changes together with what others changed since they opened the form. Fields they left alone keep
   * the newest value. When both changed the same field, nothing is saved and the person chooses.
   */
  merge<K extends string>(what: { title: string; entity?: Entity; entityId?: number }, fields: Record<K, Field>): Promise<Record<K, never>>;
};
type Def<S extends z.ZodType> = { input: S; need: [Section, Level] | "any"; run(c: Ctx, input: z.output<S>): Promise<unknown> };
export const action = <S extends z.ZodType>(def: Def<S>) => def as unknown as Def<z.ZodType>;
export type Actions = Record<string, Def<z.ZodType>>;
/** `was`: what each field held when the person started. `take`: fields where they chose the other person's value. */
export type PerformOpts = { clientId?: string; madeAt?: string; was?: Record<string, unknown>; take?: string[] };

/** What always works, also at a company that did not pay: taking access away, and what someone sets for themselves. */
const ALWAYS = new Set(["team.remove", "alerts.read", "emails.save"]);
export async function mustBePaid(db: DB, companyId: number) { if (await isLocked(db, companyId)) throw new Refuse(LOCKED, 402); }

const lines = new Map<number, Promise<unknown>>();
/** Changes of one company go through one at a time, so nobody works with numbers that are being changed. */
function inLine<T>(companyId: number, run: () => Promise<T>): Promise<T> {
  const mine = (lines.get(companyId) ?? Promise.resolve()).then(run, run);
  const done = mine.catch(() => {}).then(() => { if (lines.get(companyId) === done) lines.delete(companyId); });
  lines.set(companyId, done);
  return mine;
}
type Touch = { by: number | null; who: string; entity?: Entity | null; entityId?: number | null };
/** Tells every open page of the company that something changed. Also makes two changes at once wait for each other, across servers. */
export const touch = async (tx: DB, companyId: number, by: Touch) => (await tx.pulse.put({ id: companyId }, { entity: null, entityId: null, ...by, at: now() }, { rev: 1 })).rev;

export async function perform(all: Actions, s: Session, name: string, payload: unknown, opts: PerformOpts = {}) {
  const def = Object.hasOwn(all, name) ? all[name] : undefined;
  if (!def) throw new Refuse("This action does not exist", 404);
  if (def.need !== "any" && !can(s.user.role, def.need[0], def.need[1])) throw new Refuse(`Your role cannot change ${def.need[0].toLowerCase()}. Ask a super admin.`, 403);
  const read = def.input.safeParse(payload);
  if (!read.success) throw new Refuse(read.error.issues[0]?.message ?? "Check what you typed");

  // Offline changes keep the time they were made, but never one in the future.
  const clock = now(), made = opts.madeAt ? new Date(opts.madeAt) : clock;
  const at = Number.isNaN(made.getTime()) || made > clock ? clock : made;
  const companyId = s.company.id, db = await getDb();
  if (!ALWAYS.has(name)) await mustBePaid(db, companyId);
  return inLine(companyId, () => db.transaction(async (tx) => {
    const rev = await touch(tx, companyId, { by: s.user.id, who: s.user.name });
    const key = opts.clientId ? `${companyId}:${opts.clientId}` : null;
    if (key) {
      const before = await tx.changes.one({ id: key });
      if (before) return { result: before.result, rev, mail: undefined };
      await tx.changes.add({ id: key, companyId, action: name, at: clock });
    }
    // Settings and sites can have changed since this person's request came in.
    const company = await tx.companies.one({ id: companyId });
    const fresh: Session = { ...s, company: company!, sites: await tx.sites.find({ companyId }, { sort: { id: 1 } }) };
    const letters: Letter[] = [];
    let first: LogEntry | undefined, told = 0;
    const ctx: Ctx = {
      tx, s: fresh, companyId, at, on: local(at).date,
      async log(e) {
        first ??= e;
        const { auto, detail, ...rest } = e;
        await tx.activity.add({ companyId, at, who: auto ? "Loadline" : s.user.name, whoSub: auto ?? s.user.role, ...rest, detail: detail ?? {} });
      },
      async hist(entity, entityId, text, who = s.user.name) { await tx.history.add({ companyId, entity, entityId, at, who, text }); },
      mail(m) { letters.push(m); },
      async tell(kind, e) { await tx.alerts.add({ tone: "blue", siteId: null, ...e, companyId, kind, key: `event:${rev}:${told++}`, event: true, by: s.user.id, at: new Date() }); },
      knew: (k) => !opts.was || Object.hasOwn(opts.was, k),
      saw: (k) => opts.was?.[k],
      took: !!opts.take?.length,
      async merge(what, fields) {
        const out: Record<string, unknown> = {}, clash: Clash["fields"] = [];
        for (const [k, f] of Object.entries<Field>(fields)) {
          const known = !!opts.was && Object.hasOwn(opts.was, k), was = opts.was?.[k];
          out[k] = f.mine === undefined || opts.take?.includes(k) || (known && same(was, f.mine)) ? f.now : f.mine;
          if (!known || opts.take?.includes(k) || f.mine === undefined || same(was, f.mine) || same(f.now, was) || same(f.now, f.mine)) continue;
          const say = (v: unknown) => (same(v, null) ? "Blank" : f.say ? f.say(v) : String(v));
          clash.push({ key: k, label: f.label, was: say(was), mine: say(f.mine), theirs: say(f.now), now: f.now ?? null });
        }
        if (clash.length) {
          const last = what.entity ? await tx.activity.one({ companyId, entity: what.entity, ...(what.entityId ? { entityId: what.entityId } : {}) }, { at: -1, id: -1 }) : null;
          throw new Refuse("Someone else changed this at the same time", 409, { kind: "fields", title: what.title, by: last?.who ?? "Someone", at: last?.at.toISOString() ?? null, fields: clash } satisfies Clash);
        }
        return out as never;
      },
    };
    const out = (await def.run(ctx, read.data)) ?? null;
    if (first?.entity) await tx.pulse.set({ id: companyId }, { entity: first.entity, entityId: first.entityId ?? null });
    if (key) await tx.changes.set({ id: key }, { result: out });
    // Emails are written down together with the change, so one never happens without the other.
    return { result: out, rev, mail: letters.length ? await post(tx, letters.map((m) => ({ companyId, ...m }))) : undefined };
  }));
}

type Found = "rentals" | "contractors" | "stock" | "tanks" | "backloads" | "backloadLines" | "invoices" | "files" | "sites" | "users" | "agoDeliveries" | "deliveries" | "activity" | "imports" | "reportSchedules";
/** Finds one record of this company, or stops. */
export async function find<K extends Found>(c: Ctx, table: K, id: number, what: string): Promise<Row<K>> {
  const row = await c.tx[table as "rentals"].one({ id, companyId: c.companyId });
  if (!row) throw new Refuse(`${what} was not found. It may have been removed.`, 404);
  return row as unknown as Row<K>;
}
/** The next RN-1064, MAT-0508 or BL-0420. */
export async function nextCode(c: Ctx, table: "rentals" | "stock" | "backloads", prefix: string, first: number, width: number) {
  const { companyId } = c;
  const codes = table === "backloads" ? (await c.tx.backloads.find({ companyId })).map((x) => x.number) : (await c.tx[table as "stock"].find({ companyId })).map((x) => x.code);
  const top = codes.reduce((n, v) => Math.max(n, +(v.match(/^[A-Z]+-(\d+)$/)?.[1] ?? 0)), first - 1);
  return (step = 1) => `${prefix}-${String(top + step).padStart(width, "0")}`;
}

// Things people type
export const text = (what: string, max = 200) => z.string({ error: `Fill in ${what}` }).trim().min(1, `Fill in ${what}`).max(max, `${what[0].toUpperCase()}${what.slice(1)} is too long`);
export const maybe = (max = 200) => z.string().trim().max(max).optional().transform((v) => v || null);
export const id = z.number().int().positive();
export const day = (what: string) => z.string({ error: `Fill in ${what}` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${what[0].toUpperCase()}${what.slice(1)} is not a real date`);
export const amount = (what: string) => z.number({ error: `${what[0].toUpperCase()}${what.slice(1)} must be a number` }).positive(`${what[0].toUpperCase()}${what.slice(1)} must be more than zero`).max(1e13);
export const email = z.email("That email address does not look right").trim().toLowerCase().max(200);
export { z };
export type { Row };
